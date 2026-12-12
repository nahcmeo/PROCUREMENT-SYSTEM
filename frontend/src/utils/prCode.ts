/**
 * Formats a Purchase Request code uniformly across all modules as PR-YYYYMMDD-NNN.
 */
export function formatPRCode(pr?: { maYeuCau?: number; ngayTao?: string } | null): string {
  if (!pr || !pr.maYeuCau) return '-';
  const idStr = String(pr.maYeuCau).padStart(3, '0');
  if (pr.ngayTao) {
    const d = new Date(pr.ngayTao);
    if (!isNaN(d.getTime())) {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `PR-${y}${m}${day}-${idStr}`;
    }
  }
  return `PR-${idStr}`;
}
