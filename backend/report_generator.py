"""
On-Demand Audit Report Generators (Excel via pandas + openpyxl, PDF via matplotlib + fpdf2)
for the School Diamond Jubilee Fund Management (1966-2026) backend and GitHub Actions backup.
"""

from __future__ import annotations

import argparse
import io
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import pandas as pd  # noqa: E402
from dotenv import load_dotenv  # noqa: E402
from fpdf import FPDF  # noqa: E402
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side  # noqa: E402
from openpyxl.utils import get_column_letter  # noqa: E402
from supabase import Client  # noqa: E402

from auth_otp import get_supabase_admin  # noqa: E402

ROYAL_NAVY_HEX = "1E3A8A"
WARM_GOLD_HEX = "D97706"
EMERALD_HEX = "059669"
SLATE_BG_HEX = "F8FAFC"


def format_inr(amount: float | int) -> str:
    rounded = int(round(float(amount or 0)))
    return f"Rs. {rounded:,}"


def fetch_ledger_snapshot(sb: Client) -> dict[str, Any]:
    """Read live transparent views from Supabase PostgreSQL (masked donor phones)."""
    kpis_resp = sb.table("public_fund_kpis").select("*").limit(1).execute()
    kpis = (kpis_resp.data or [{}])[0]

    batches_resp = (
        sb.table("public_batch_leaderboard")
        .select("*")
        .order("combined_total", desc=True)
        .execute()
    )
    batches = batches_resp.data or []

    contribs_resp = (
        sb.table("public_contributions")
        .select(
            "contribution_date, batch_code, alumnus_name, masked_phone, "
            "contribution_type, amount, payment_mode, txn_ref, pending_delete, created_by_name"
        )
        .order("contribution_date", desc=True)
        .execute()
    )
    contributions = contribs_resp.data or []

    expenses_resp = (
        sb.table("expenses")
        .select(
            "expense_date, title, category, vendor, amount, paid_by, "
            "invoice_number, receipt_url, pending_delete"
        )
        .order("expense_date", desc=True)
        .execute()
    )
    expenses = expenses_resp.data or []

    branding_resp = (
        sb.table("app_settings")
        .select("app_name, school_location")
        .eq("id", "branding")
        .limit(1)
        .execute()
    )
    branding_row = (branding_resp.data or [{}])[0]

    return {
        "branding": {
            "app_name": str(branding_row.get("app_name") or "School Diamond Jubilee Fund (1966-2026)"),
            "school_location": str(branding_row.get("school_location") or "Official Public Audit"),
        },
        "kpis": {
            "memberships_total": float(kpis.get("memberships_total", 0) or 0),
            "memberships_count": int(kpis.get("memberships_count", 0) or 0),
            "donations_total": float(kpis.get("donations_total", 0) or 0),
            "donations_count": int(kpis.get("donations_count", 0) or 0),
            "expenses_total": float(kpis.get("expenses_total", 0) or 0),
            "expenses_count": int(kpis.get("expenses_count", 0) or 0),
            "net_balance": float(kpis.get("net_balance", 0) or 0),
        },
        "batches": batches,
        "contributions": contributions,
        "expenses": expenses,
        "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
    }


def build_excel_report(sb: Client) -> bytes:
    """Generate a formatted multi-sheet Excel audit ledger using pandas + openpyxl."""
    snap = fetch_ledger_snapshot(sb)
    kpis = snap["kpis"]
    branding = snap["branding"]

    summary_df = pd.DataFrame(
        [
            {"Metric": "Report Title", "Value": branding["app_name"], "Notes": branding["school_location"]},
            {"Metric": "Generated At", "Value": snap["generated_at"], "Notes": "UTC Timestamp"},
            {"Metric": "Memberships (Fixed Rs. 1,000)", "Value": kpis["memberships_total"], "Notes": f"{kpis['memberships_count']} Alumni Paid"},
            {"Metric": "Event Donations", "Value": kpis["donations_total"], "Notes": f"{kpis['donations_count']} Contributions"},
            {"Metric": "Total Expenses", "Value": kpis["expenses_total"], "Notes": f"{kpis['expenses_count']} Bills Logged"},
            {"Metric": "Net Balance in Hand", "Value": kpis["net_balance"], "Notes": "Verified Reserve"},
        ]
    )

    batches_df = pd.DataFrame(
        [
            {
                "10th Batch": b["batch_code"],
                "Members Count": int(b.get("members_count", 0) or 0),
                "Memberships (INR)": float(b.get("memberships_total", 0) or 0),
                "Donations (INR)": float(b.get("donations_total", 0) or 0),
                "Combined Total (INR)": float(b.get("combined_total", 0) or 0),
                "Goal (INR)": float(b.get("goal_amount", 40000) or 40000),
            }
            for b in snap["batches"]
        ]
    )

    contribs_df = pd.DataFrame(
        [
            {
                "Date": c.get("contribution_date", ""),
                "10th Batch": c.get("batch_code", ""),
                "Alumnus Name": c.get("alumnus_name", ""),
                "Masked Mobile": c.get("masked_phone", ""),
                "Type": c.get("contribution_type", ""),
                "Amount (INR)": float(c.get("amount", 0) or 0),
                "Payment Mode": c.get("payment_mode", ""),
                "Reference": c.get("txn_ref", ""),
                "Status": "Pending Delete" if c.get("pending_delete") else "Verified",
                "Logged By": c.get("created_by_name", ""),
            }
            for c in snap["contributions"]
        ]
    )

    expenses_df = pd.DataFrame(
        [
            {
                "Date": e.get("expense_date", ""),
                "Title": e.get("title", ""),
                "Category": e.get("category", ""),
                "Vendor": e.get("vendor", ""),
                "Amount (INR)": float(e.get("amount", 0) or 0),
                "Paid By": e.get("paid_by", ""),
                "Invoice No": e.get("invoice_number", ""),
                "Status": "Pending Delete" if e.get("pending_delete") else "Active",
                "Receipt URL": e.get("receipt_url") or "",
            }
            for e in snap["expenses"]
        ]
    )

    output = io.BytesIO()
    with pd.ExcelWriter(output, engine="openpyxl") as writer:
        summary_df.to_excel(writer, sheet_name="Executive Summary", index=False)
        batches_df.to_excel(writer, sheet_name="Batch Leaderboard", index=False)
        contribs_df.to_excel(writer, sheet_name="Contributions", index=False)
        expenses_df.to_excel(writer, sheet_name="Expenses", index=False)

        header_fill = PatternFill(start_color=ROYAL_NAVY_HEX, end_color=ROYAL_NAVY_HEX, fill_type="solid")
        header_font = Font(name="Calibri", size=11, bold=True, color="FFFFFF")
        thin_border = Border(
            left=Side(style="thin", color="CBD5E1"),
            right=Side(style="thin", color="CBD5E1"),
            top=Side(style="thin", color="CBD5E1"),
            bottom=Side(style="thin", color="CBD5E1"),
        )

        for sheet_name in writer.sheets:
            ws = writer.sheets[sheet_name]
            ws.freeze_panes = "A2"
            for col_idx, cell in enumerate(ws[1], start=1):
                cell.fill = header_fill
                cell.font = header_font
                cell.alignment = Alignment(horizontal="center", vertical="center")
                cell.border = thin_border

                max_len = max(
                    len(str(cell.value or "")),
                    *(len(str(ws.cell(row=r, column=col_idx).value or "")) for r in range(2, ws.max_row + 1)),
                )
                ws.column_dimensions[get_column_letter(col_idx)].width = min(max_len + 5, 42)

            for row in ws.iter_rows(min_row=2, max_row=ws.max_row):
                for cell in row:
                    cell.border = thin_border
                    if isinstance(cell.value, (int, float)) and "Count" not in str(ws.cell(1, cell.column).value):
                        cell.number_format = "#,##0"

    output.seek(0)
    return output.read()


def _render_top_batches_chart(batches: list[dict[str, Any]]) -> io.BytesIO:
    top5 = [b for b in batches if float(b.get("combined_total", 0) or 0) > 0][:5]
    if not top5:
        top5 = batches[:5]

    labels = [b["batch_code"] for b in reversed(top5)]
    values = [float(b.get("combined_total", 0) or 0) for b in reversed(top5)]
    colors = ["#D97706", "#059669", "#059669", "#1E3A8A", "#1E3A8A"][-len(labels) :]

    fig, ax = plt.subplots(figsize=(6.2, 2.8), dpi=220)
    fig.patch.set_facecolor("#FFFFFF")
    ax.set_facecolor("#F8FAFC")
    bars = ax.barh(labels, values, color=colors, height=0.55)
    ax.set_title("Top Contributing 10th Batches (INR)", fontsize=11, fontweight="bold", color="#1E3A8A", pad=10)
    ax.set_xlabel("Combined Collections (INR)", fontsize=8.5, color="#475569")
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)
    ax.grid(axis="x", linestyle="--", alpha=0.35, color="#94A3B8")
    ax.tick_params(axis="both", labelsize=8.5, colors="#0F172A")

    for bar, val in zip(bars, values):
        ax.text(
            bar.get_width() + max(values + [1]) * 0.015,
            bar.get_y() + bar.get_height() / 2,
            f"Rs. {int(round(val)):,}",
            va="center",
            fontsize=8,
            fontweight="bold",
            color="#1E3A8A",
        )

    plt.tight_layout()
    buf = io.BytesIO()
    fig.savefig(buf, format="png", dpi=220)
    plt.close(fig)
    buf.seek(0)
    return buf


def _render_expense_donut_chart(expenses: list[dict[str, Any]]) -> io.BytesIO:
    totals_by_cat: dict[str, float] = {}
    for e in expenses:
        cat = str(e.get("category") or "Misc")
        totals_by_cat[cat] = totals_by_cat.get(cat, 0.0) + float(e.get("amount", 0) or 0)

    if not totals_by_cat:
        totals_by_cat = {"No Expenses Logged": 1.0}

    labels = list(totals_by_cat.keys())
    values = list(totals_by_cat.values())
    palette = ["#1E3A8A", "#D97706", "#059669", "#3B82F6", "#64748B", "#DC2626"]

    fig, ax = plt.subplots(figsize=(6.2, 2.8), dpi=220)
    fig.patch.set_facecolor("#FFFFFF")
    wedges, _, autotexts = ax.pie(
        values,
        autopct="%1.0f%%",
        startangle=140,
        colors=palette[: len(labels)],
        wedgeprops={"width": 0.42, "edgecolor": "#FFFFFF", "linewidth": 1.5},
        textprops={"fontsize": 8, "color": "#FFFFFF", "fontweight": "bold"},
    )
    ax.set_title("Expense Breakdown by Category", fontsize=11, fontweight="bold", color="#1E3A8A", pad=8)
    ax.legend(
        wedges,
        [f"{lbl} (Rs. {int(round(val)):,})" for lbl, val in zip(labels, values)],
        loc="center left",
        bbox_to_anchor=(1.02, 0.5),
        frameon=False,
        fontsize=8,
    )
    for t in autotexts:
        t.set_fontsize(7.5)

    plt.tight_layout()
    buf = io.BytesIO()
    fig.savefig(buf, format="png", dpi=220)
    plt.close(fig)
    buf.seek(0)
    return buf


def build_pdf_report(sb: Client) -> bytes:
    """Generate a high-DPI visual PDF audit report using matplotlib + fpdf2."""
    snap = fetch_ledger_snapshot(sb)
    kpis = snap["kpis"]
    branding = snap["branding"]
    safe_title = branding["app_name"].encode("latin-1", "replace").decode("latin-1")
    safe_loc = branding["school_location"].encode("latin-1", "replace").decode("latin-1")

    pdf = FPDF(orientation="P", unit="mm", format="A4")
    pdf.set_auto_page_break(auto=True, margin=14)
    pdf.add_page()

    # Royal Navy Banner
    pdf.set_fill_color(30, 58, 138)
    pdf.rect(0, 0, 210, 30, style="F")
    pdf.set_fill_color(217, 119, 6)
    pdf.rect(0, 30, 210, 1.5, style="F")

    pdf.set_text_color(255, 255, 255)
    pdf.set_font("Helvetica", "B", 15)
    pdf.set_xy(14, 7)
    pdf.cell(0, 8, safe_title[:68], new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", "", 9.5)
    pdf.set_xy(14, 17)
    pdf.cell(0, 6, f"{safe_loc[:52]}  |  Generated {snap['generated_at']}", new_x="LMARGIN", new_y="NEXT")

    # 2x2 KPI Summary Grid
    pdf.set_y(37)
    cards = [
        ("Memberships (Rs. 1,000/ea)", format_inr(kpis["memberships_total"]), f"{kpis['memberships_count']} Alumni Paid", False),
        ("Event Donations", format_inr(kpis["donations_total"]), f"{kpis['donations_count']} Contributions", False),
        ("Total Expenses", format_inr(kpis["expenses_total"]), f"{kpis['expenses_count']} Bills Logged", False),
        ("Net Balance in Hand", format_inr(kpis["net_balance"]), "Verified Reserve", True),
    ]

    for idx, (label, val, sub, highlighted) in enumerate(cards):
        col = idx % 2
        row = idx // 2
        x = 14 + col * 93
        y = 37 + row * 24
        if highlighted:
            pdf.set_fill_color(30, 58, 138)
            pdf.set_draw_color(217, 119, 6)
            pdf.rect(x, y, 89, 21, style="DF")
            pdf.set_text_color(219, 234, 254)
        else:
            pdf.set_fill_color(248, 250, 252)
            pdf.set_draw_color(203, 213, 225)
            pdf.rect(x, y, 89, 21, style="DF")
            pdf.set_text_color(71, 85, 105)

        pdf.set_font("Helvetica", "B", 8.5)
        pdf.set_xy(x + 4, y + 2.5)
        pdf.cell(81, 4.5, label)

        pdf.set_text_color(255, 255, 255) if highlighted else pdf.set_text_color(15, 23, 42)
        pdf.set_font("Helvetica", "B", 12.5)
        pdf.set_xy(x + 4, y + 8)
        pdf.cell(81, 6, val)

        pdf.set_text_color(253, 230, 138) if highlighted else pdf.set_text_color(5, 150, 105)
        pdf.set_font("Helvetica", "", 8)
        pdf.set_xy(x + 4, y + 15)
        pdf.cell(81, 4.5, sub)

    # Embedded High-DPI Matplotlib Charts
    batch_chart = _render_top_batches_chart(snap["batches"])
    expense_chart = _render_expense_donut_chart(snap["expenses"])

    pdf.image(batch_chart, x=14, y=90, w=182)
    pdf.image(expense_chart, x=14, y=172, w=182)

    # Page 2: Itemized Transparent Expenses & Recent Masked Contributions
    pdf.add_page()
    pdf.set_text_color(30, 58, 138)
    pdf.set_font("Helvetica", "B", 12)
    pdf.cell(0, 8, "Verified Expense Ledger", new_x="LMARGIN", new_y="NEXT")

    pdf.set_fill_color(30, 58, 138)
    pdf.set_text_color(255, 255, 255)
    pdf.set_font("Helvetica", "B", 8.5)
    col_widths = [24, 58, 34, 42, 24]
    headers = ["Date", "Description", "Category", "Vendor", "Amount"]
    for w, h in zip(col_widths, headers):
        pdf.cell(w, 7, h, border=1, fill=True)
    pdf.ln()

    pdf.set_text_color(15, 23, 42)
    pdf.set_font("Helvetica", "", 8)
    for exp in snap["expenses"][:25]:
        pdf.cell(col_widths[0], 6.5, str(exp.get("expense_date", ""))[:12], border=1)
        pdf.cell(col_widths[1], 6.5, str(exp.get("title", ""))[:32], border=1)
        pdf.cell(col_widths[2], 6.5, str(exp.get("category", ""))[:19], border=1)
        pdf.cell(col_widths[3], 6.5, str(exp.get("vendor", ""))[:23], border=1)
        pdf.cell(col_widths[4], 6.5, format_inr(exp.get("amount", 0)), border=1, align="R")
        pdf.ln()

    pdf.ln(6)
    pdf.set_text_color(30, 58, 138)
    pdf.set_font("Helvetica", "B", 12)
    pdf.cell(0, 8, "Recent Alumni Contributions (Public Masked Directory)", new_x="LMARGIN", new_y="NEXT")

    pdf.set_fill_color(30, 58, 138)
    pdf.set_text_color(255, 255, 255)
    pdf.set_font("Helvetica", "B", 8.5)
    c_widths = [24, 24, 48, 30, 32, 24]
    c_headers = ["Date", "10th Batch", "Alumnus Name", "Mobile", "Type / Mode", "Amount"]
    for w, h in zip(c_widths, c_headers):
        pdf.cell(w, 7, h, border=1, fill=True)
    pdf.ln()

    pdf.set_text_color(15, 23, 42)
    pdf.set_font("Helvetica", "", 8)
    for c in snap["contributions"][:30]:
        pdf.cell(c_widths[0], 6.5, str(c.get("contribution_date", ""))[:12], border=1)
        pdf.cell(c_widths[1], 6.5, str(c.get("batch_code", ""))[:10], border=1)
        pdf.cell(c_widths[2], 6.5, str(c.get("alumnus_name", ""))[:26], border=1)
        pdf.cell(c_widths[3], 6.5, str(c.get("masked_phone", ""))[:14], border=1)
        pdf.cell(c_widths[4], 6.5, f"{c.get('contribution_type', '')[:6]} / {c.get('payment_mode', '')[:6]}", border=1)
        pdf.cell(c_widths[5], 6.5, format_inr(c.get("amount", 0)), border=1, align="R")
        pdf.ln()

    return bytes(pdf.output())


if __name__ == "__main__":
    load_dotenv()
    parser = argparse.ArgumentParser(description="Export Diamond Jubilee Fund Excel backup.")
    parser.add_argument("--out", required=True, help="Output .xlsx path")
    args = parser.parse_args()

    supabase_client = get_supabase_admin()
    excel_bytes = build_excel_report(supabase_client)
    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_bytes(excel_bytes)
    print(f"Wrote Excel backup to {out_path} ({len(excel_bytes)} bytes)")
