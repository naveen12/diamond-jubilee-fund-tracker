import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_BASE64_CHARS = 7_000_000; // ~5 MB binary image

let geminiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Add your key in Settings > Secrets to enable automatic UPI screenshot scanning.'
    );
  }
  if (!geminiClient) {
    geminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return geminiClient;
}

interface ExtractedUpiReceipt {
  utrNumber: string;
  amount: number | null;
  payerName: string;
  paymentApp: string;
  paymentDate: string;
  statusText: string;
  confidence: 'high' | 'medium' | 'low';
}

async function createServer() {
  const app = express();
  const port = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';

  app.disable('x-powered-by');
  app.use(express.json({ limit: '8mb' }));

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'diamond-jubilee-fund-server' });
  });

  // Server-side UPI Screenshot OCR & UTR Extraction via Gemini Vision
  app.post('/api/extract-upi-receipt', async (req, res) => {
    try {
      const { imageBase64, mimeType } = (req.body ?? {}) as {
        imageBase64?: unknown;
        mimeType?: unknown;
      };

      if (typeof mimeType !== 'string' || !ALLOWED_IMAGE_MIMES.has(mimeType)) {
        return res.status(415).json({
          error: 'Only JPEG, PNG, or WebP UPI payment screenshots are supported.',
        });
      }

      if (typeof imageBase64 !== 'string' || imageBase64.length < 100) {
        return res.status(400).json({
          error: 'Please upload a valid UPI payment screenshot image.',
        });
      }

      const cleanedBase64 = imageBase64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '').trim();
      if (cleanedBase64.length > MAX_IMAGE_BASE64_CHARS || !/^[A-Za-z0-9+/=]+$/.test(cleanedBase64)) {
        return res.status(413).json({
          error: 'Screenshot image is invalid or exceeds the 5 MB size limit.',
        });
      }

      const ai = getGeminiClient();

      const prompt = [
        'Analyze this Indian UPI payment confirmation screenshot (such as Google Pay, PhonePe, Paytm, BHIM, Amazon Pay, CRED, or any Indian bank UPI app).',
        'Extract the exact UTR / UPI Transaction Reference / RRN number (typically a 12-digit number labeled "UTR", "UPI transaction ID", "UPI Ref No", "Reference No", or "RRN").',
        'Also extract the paid amount in INR (number only), payer/sender name if visible (not the recipient), payment app name, payment date if visible, and payment status text.',
        'Return empty string "" or null if a field is not visible. Never guess or fabricate a UTR number.',
      ].join(' ');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: cleanedBase64,
              },
            },
            { text: prompt },
          ],
        },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              utrNumber: {
                type: Type.STRING,
                description:
                  'Exact UTR / UPI Reference / RRN number (usually 12 digits, digits/letters only, no spaces). Empty string if not found.',
              },
              amount: {
                type: Type.NUMBER,
                nullable: true,
                description: 'Payment amount in INR as a numeric value (e.g. 1000 or 5000), or null if unclear.',
              },
              payerName: {
                type: Type.STRING,
                description: 'Sender/payer name if shown on the receipt, else empty string.',
              },
              paymentApp: {
                type: Type.STRING,
                description: 'Detected UPI app name (e.g. Google Pay, PhonePe, Paytm, BHIM, Bank UPI).',
              },
              paymentDate: {
                type: Type.STRING,
                description: 'Payment date/time shown on screenshot, else empty string.',
              },
              statusText: {
                type: Type.STRING,
                description: 'Transaction status shown (e.g. Completed, Payment Successful, Paid).',
              },
              confidence: {
                type: Type.STRING,
                description: 'One of: high, medium, low.',
              },
            },
            required: ['utrNumber', 'payerName', 'paymentApp', 'paymentDate', 'statusText', 'confidence'],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      let parsed: Partial<ExtractedUpiReceipt> = {};
      try {
        parsed = JSON.parse(rawText) as Partial<ExtractedUpiReceipt>;
      } catch {
        return res.status(502).json({
          error: 'Could not read structured details from the uploaded screenshot. Please try a clearer screenshot or enter the UTR manually.',
        });
      }

      const rawUtr = typeof parsed.utrNumber === 'string' ? parsed.utrNumber.replace(/\s+/g, '').slice(0, 48) : '';
      const rawAmount =
        typeof parsed.amount === 'number' && Number.isFinite(parsed.amount) && parsed.amount > 0 && parsed.amount <= 10000000
          ? Math.round(parsed.amount)
          : null;
      const confidence =
        parsed.confidence === 'high' || parsed.confidence === 'medium' || parsed.confidence === 'low'
          ? parsed.confidence
          : rawUtr.length >= 10
            ? 'high'
            : 'low';

      const result: ExtractedUpiReceipt = {
        utrNumber: rawUtr,
        amount: rawAmount,
        payerName: typeof parsed.payerName === 'string' ? parsed.payerName.trim().slice(0, 100) : '',
        paymentApp: typeof parsed.paymentApp === 'string' ? parsed.paymentApp.trim().slice(0, 40) : 'UPI',
        paymentDate: typeof parsed.paymentDate === 'string' ? parsed.paymentDate.trim().slice(0, 40) : '',
        statusText: typeof parsed.statusText === 'string' ? parsed.statusText.trim().slice(0, 40) : '',
        confidence,
      };

      return res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to scan UPI screenshot.';
      console.error('UPI screenshot extraction error:', msg);
      const isKeyErr = /API_KEY|PERMISSION_DENIED|403|not configured/i.test(msg);
      return res.status(isKeyErr ? 503 : 500).json({
        error: isKeyErr
          ? 'Automatic UTR scanning requires GEMINI_API_KEY in Settings > Secrets. You can still attach the screenshot and enter the UTR manually.'
          : msg,
      });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('/{*path}', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Diamond Jubilee Fund server listening on http://0.0.0.0:${port}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
