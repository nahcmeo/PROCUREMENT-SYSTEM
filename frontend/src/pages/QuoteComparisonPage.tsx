import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  FileSpreadsheet, Check, CheckCircle2, AlertTriangle,
  Star, ShoppingBag, X, ArrowLeft
} from 'lucide-react';
import api from '../services/api';
import { BaoGia, YeuCauMuaSam } from '../types';
import { useAuth } from '../context/AuthContext';
import { formatPRCode } from '../utils/prCode';

interface QuoteComparisonPageProps {
  onBreadcrumbChange?: (sub?: string, show?: boolean) => void;
}

interface RankingInfo {
  maNhaCungCap: number;
  diemChatLuong: number;
  diemGiaCa: number;
  diemTienDo: number;
  tongDiem: number;
  soLanDanhGia: number;
}

export const QuoteComparisonPage: React.FC<QuoteComparisonPageProps> = ({ onBreadcrumbChange }) => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { currentUser } = useAuth();

  const [prsWithQuotes, setPrsWithQuotes] = useState<YeuCauMuaSam[]>([]);
  const [selectedPRId, setSelectedPRId] = useState<number | null>(null);
  const [currentPR, setCurrentPR] = useState<YeuCauMuaSam | null>(null);
  const [quotes, setQuotes] = useState<BaoGia[]>([]);
  const [rankings, setRankings] = useState<Record<number, RankingInfo>>({});
  const [prIdsWithPO, setPrIdsWithPO] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState<boolean>(true);
  const [loadingPR, setLoadingPR] = useState<boolean>(false);
  const [selectingId, setSelectingId] = useState<number | null>(null);
  const [confirmQuote, setConfirmQuote] = useState<BaoGia | null>(null);
  const [showAllInMatrix, setShowAllInMatrix] = useState<boolean>(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; title: string; desc?: string } | null>(null);

  const canChooseSupplier = useMemo(() => {
    return currentUser?.vaiTros?.some(v => v.maVaiTro === 'NHAN_VIEN_MUA_HANG' || v.maVaiTro === 'ADMIN');
  }, [currentUser]);

  useEffect(() => {
    if (onBreadcrumbChange) {
      onBreadcrumbChange('So sánh báo giá', false);
    }
    loadInitialData();
  }, []);

  const showBanner = (type: 'success' | 'error', title: string, desc?: string) => {
    setBanner({ type, title, desc });
    setTimeout(() => setBanner(null), 4500);
  };

  const loadInitialData = async () => {
    setLoading(true);
    try {
      const [prsRes, rankingsRes, ordersRes] = await Promise.all([
        api.get<YeuCauMuaSam[]>('/yeu-cau-mua-sam'),
        api.get<any[]>('/danh-gia/xep-hang').catch(() => ({ data: [] })),
        api.get<any[]>('/don-mua-hang').catch(() => ({ data: [] }))
      ]);

      const poPrIds = new Set<number>();
      if (Array.isArray(ordersRes.data)) {
        ordersRes.data.forEach((o: any) => {
          if (o.trangThai === 'DA_HUY') return;
          const prId = o.yeuCauMuaSam?.maYeuCau;
          if (prId) poPrIds.add(Number(prId));
        });
      }
      setPrIdsWithPO(poPrIds);

      const rankMap: Record<number, RankingInfo> = {};
      if (Array.isArray(rankingsRes.data)) {
        rankingsRes.data.forEach((r: any) => {
          const sId = r.maNhaCungCap || (r.nhaCungCap && r.nhaCungCap.maNhaCungCap);
          if (sId) {
            rankMap[sId] = {
              maNhaCungCap: sId,
              diemChatLuong: Number(r.diemChatLuong ?? r.diemChatLuongTB ?? 0),
              diemGiaCa: Number(r.diemGiaCa ?? r.diemGiaCaTB ?? 0),
              diemTienDo: Number(r.diemTienDo ?? r.diemTienDoTB ?? 0),
              tongDiem: Number(r.tongDiem ?? r.diemTongTB ?? 0),
              soLanDanhGia: Number(r.soLanDanhGia ?? 0),
            };
          }
        });
      }
      setRankings(rankMap);

      const relevantPRs = prsRes.data.filter(p =>
        p.trangThai === 'DA_DUYET' ||
        p.trangThai === 'CHO_BAO_GIA' ||
        p.trangThai === 'DA_CHON_NCC' ||
        p.trangThai === 'DA_HOAN_THANH'
      );
      setPrsWithQuotes(relevantPRs);

      const paramId = searchParams.get('prId');
      if (paramId) {
        const found = relevantPRs.find(p => p.maYeuCau === Number(paramId));
        if (found) {
          await handleSelectPR(found.maYeuCau!);
          return;
        }
      }

      if (relevantPRs.length > 0) {
        await handleSelectPR(relevantPRs[0].maYeuCau!);
      }
    } catch (err: any) {
      console.error(err);
      showBanner('error', 'Lỗi tải dữ liệu so sánh', err.message || 'Vui lòng kiểm tra kết nối máy chủ.');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectPR = async (prId: number, silent = false) => {
    setSelectedPRId(prId);
    if (!silent) {
      setShowAllInMatrix(false);
      setLoadingPR(true);
    }
    try {
      const res = await api.get<{ yeuCau: YeuCauMuaSam; baoGiaList: BaoGia[] }>(`/bao-gia/so-sanh/${prId}`);
      setCurrentPR(res.data.yeuCau);
      const quotedOnly = (res.data.baoGiaList || []).filter((q) => (q.tongTienBaoGia ?? 0) > 0);
      // Keep stable price order (lowest -> highest) so selecting a supplier doesn't jump rows around
      const sorted = [...quotedOnly].sort(
        (a, b) => a.tongTienBaoGia - b.tongTienBaoGia
      );
      setQuotes(sorted);
    } catch (err: any) {
      console.error(err);
      showBanner('error', 'Lỗi nạp bảng so sánh', err.message);
    } finally {
      if (!silent) {
        setLoadingPR(false);
      }
    }
  };

  const formatCurrency = (val?: number) => {
    return `${new Intl.NumberFormat('vi-VN').format(Math.round(val || 0))} đ`;
  };

  const lowestQuoteId = useMemo(() => {
    if (quotes.length === 0) return null;
    const min = quotes.reduce((m, q) => (q.tongTienBaoGia < m.tongTienBaoGia ? q : m), quotes[0]);
    return min.maBaoGia ?? null;
  }, [quotes]);

  const highestRatedQuoteId = useMemo(() => {
    if (quotes.length <= 1) return null;
    let bestId: number | null = null;
    let bestScore = -1;
    quotes.forEach((q) => {
      const score = rankings[q.nhaCungCap?.maNhaCungCap]?.tongDiem ?? -1;
      if (score > bestScore) {
        bestScore = score;
        bestId = q.maBaoGia ?? null;
      }
    });
    return bestScore > 0 ? bestId : null;
  }, [quotes, rankings]);

  const matrixQuotes = useMemo(() => {
    if (showAllInMatrix || quotes.length <= 3) return quotes;
    return quotes.slice(0, 3);
  }, [quotes, showAllInMatrix]);

  const handleChooseSupplier = async (quoteId: number) => {
    const prevQuotes = quotes;
    const prevPR = currentPR;

    // Optimistic update so the transition plays immediately without waiting on network
    setQuotes(prev =>
      prev.map(q => ({
        ...q,
        duocLuaChon: q.maBaoGia === quoteId
      }))
    );
    if (currentPR) {
      setCurrentPR({ ...currentPR, trangThai: 'DA_CHON_NCC' });
    }

    setSelectingId(quoteId);
    try {
      await api.post(`/bao-gia/${quoteId}/chon`);
    } catch (err: any) {
      console.error(err);
      // Roll back on failure
      setQuotes(prevQuotes);
      setCurrentPR(prevPR);
      showBanner('error', 'Không thể chọn báo giá', err.response?.data || err.message);
    } finally {
      setSelectingId(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-5" aria-busy="true" aria-label="Đang tải dữ liệu so sánh báo giá">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="h-7 w-48 bg-slate-200 rounded-lg animate-pulse" />
            <div className="h-4 w-80 max-w-full bg-slate-200/70 rounded-lg animate-pulse" />
          </div>
          <div className="h-10 w-72 bg-slate-200 rounded-lg animate-pulse" />
        </div>
        <div className="h-20 bg-white rounded-xl border border-slate-200 animate-pulse" />
        <div className="h-64 bg-white rounded-xl border border-slate-200 animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Toast Banner */}
      {banner && (
        <div
          role="status"
          className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {banner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" />
            )}
            <div>
              <div className="font-semibold text-sm">{banner.title}</div>
              {banner.desc && <div className="text-xs opacity-90 mt-0.5">{banner.desc}</div>}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            aria-label="Đóng thông báo"
            className="p-1 hover:bg-black/5 rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header & PR Selector */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={() => navigate('/bao-gia')}
            title="Quay lại Yêu cầu báo giá"
            aria-label="Quay lại Yêu cầu báo giá"
            className="mt-0.5 p-2 rounded-lg border border-[#e2e8f0] bg-white text-[#475569] hover:text-[#0f172a] hover:bg-[#f8fafc] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-[24px] font-bold text-[#0f172a] tracking-[-0.6px] leading-[32px]">
              So sánh báo giá
            </h1>
            <p className="text-[13px] text-[#64748b] leading-[19.5px] mt-0.5">
              Xếp hạng các nhà cung cấp theo tổng giá chào và đối chiếu chi tiết từng mặt hàng để chốt thầu.
            </p>
          </div>
        </div>
      </div>

      {/* Empty PR list state */}
      {prsWithQuotes.length === 0 ? (
        <div className="bg-white rounded-[12px] border border-[#e2e8f0] p-12 text-center">
          <FileSpreadsheet className="w-10 h-10 text-slate-400 mx-auto mb-3" />
          <h2 className="text-base font-semibold text-[#0f172a]">Chưa có phiếu yêu cầu nào sẵn sàng so sánh</h2>
          <p className="text-sm text-[#64748b] mt-1 max-w-md mx-auto">
            Phiếu yêu cầu cần được phê duyệt hoặc chuyển sang trạng thái chờ báo giá trước khi đối chiếu nhà cung cấp.
          </p>
        </div>
      ) : (
        <>
          {/* Compact PR Context Bar */}
          {currentPR && (
            <div className="bg-white rounded-[12px] border border-[#e2e8f0] shadow-[0px_1px_1px_rgba(0,0,0,0.05)] p-[21px] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="min-w-0 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[12px] leading-[16px] font-semibold px-[9px] py-[3px] bg-[#eef0ff] text-[#4f46e5] rounded-[4px] border border-[#d9dcf5] tabular-nums">
                    {formatPRCode(currentPR)}
                  </span>
                  <h2 className="font-bold text-[#0f172a] text-[18px] leading-[28px] truncate">
                    {currentPR.tieuDe || 'Yêu cầu mua sắm thiết bị'}
                  </h2>
                </div>
                <div className="text-[12px] leading-[16px] text-[#64748b] flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span>
                    Người tạo: <strong className="font-medium text-[#0f172a]">{currentPR.nguoiYeuCau?.hoVaTen || '-'}</strong>
                    {currentPR.nguoiYeuCau?.phongBan ? ` (${currentPR.nguoiYeuCau.phongBan})` : ''}
                  </span>
                  <span className="text-[#cbd5e1]" aria-hidden="true">•</span>
                  <span className="tabular-nums">
                    Ngày tạo: <strong className="font-medium text-[#0f172a]">{new Date(currentPR.ngayTao).toLocaleDateString('vi-VN')}</strong>
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 shrink-0">
                <div className="text-left sm:text-right">
                  <div className="text-[13px] font-medium text-[#64748b] leading-[19.5px]">Ngân sách dự toán</div>
                  <div className="text-[24px] font-bold text-[#0f172a] tracking-[-0.6px] leading-[32px] tabular-nums">
                    {formatCurrency(currentPR.tongTienDuKien)}
                  </div>
                </div>

                {currentPR.trangThai === 'DA_CHON_NCC' && !prIdsWithPO.has(currentPR.maYeuCau ?? -1) && (
                  <button
                    type="button"
                    onClick={() => navigate(`/don-mua-hang?createPrId=${currentPR.maYeuCau}`)}
                    className="h-10 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-medium rounded-[8px] inline-flex items-center gap-2 cursor-pointer text-sm whitespace-nowrap"
                  >
                    <ShoppingBag className="w-4 h-4" />
                    <span>Tạo đơn PO</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Main Comparison Area */}
          {loadingPR ? (
            <div className="h-72 bg-white rounded-xl border border-slate-200 animate-pulse" aria-busy="true" />
          ) : quotes.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-12 text-center">
              <FileSpreadsheet className="w-10 h-10 text-slate-400 mx-auto mb-3" />
              <h2 className="text-base font-semibold text-slate-900">Chưa có báo giá nào cho phiếu yêu cầu này</h2>
              <p className="text-sm text-slate-600 mt-1 max-w-md mx-auto">
                Vui lòng nhập ít nhất 1 báo giá từ nhà cung cấp để thực hiện đối chiếu.
              </p>
              <button
                type="button"
                onClick={() => navigate('/bao-gia')}
                className="mt-4 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg cursor-pointer"
              >
                Nhập báo giá ngay
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              {/* STEP 1: Vendor Ranking Cards */}
              <section className="space-y-4">
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-[#4f46e5] text-white text-[12px] font-bold inline-flex items-center justify-center shrink-0">
                    1
                  </span>
                  <h3 className="text-[18px] leading-[22.5px] font-bold text-[#0f172a]">
                    Chọn nhà cung cấp
                  </h3>
                  <span className="bg-[#f1f5f9] border border-[#e2e8f0] text-[#64748b] text-[12px] leading-[16px] font-medium px-[9px] py-[3px] rounded-full tabular-nums">
                    {quotes.length} báo giá
                  </span>
                </div>

                <div className="flex gap-4 overflow-x-auto pb-2">
                  {quotes.map((q) => {
                    const isWinner = q.duocLuaChon;
                    const isLowest = lowestQuoteId === q.maBaoGia && quotes.length > 1;
                    const isHighestRated = highestRatedQuoteId === q.maBaoGia && quotes.length > 1;
                    const budget = currentPR?.tongTienDuKien || 0;
                    const variance = budget > 0 ? q.tongTienBaoGia - budget : 0;
                    const variancePct = budget > 0 ? (variance / budget) * 100 : 0;
                    const absPct = Math.abs(variancePct);
                    const decimals = absPct < 0.01 ? 3 : absPct < 0.1 ? 2 : 1;
                    const pctLabel = `${variance < 0 ? '-' : '+'}${absPct.toFixed(decimals)}%`;
                    const rank = rankings[q.nhaCungCap?.maNhaCungCap];
                    const hasWinner = quotes.some((item) => item.duocLuaChon);
                    const canSelect =
                      canChooseSupplier &&
                      !hasWinner &&
                      quotes.length >= 2 &&
                      !prIdsWithPO.has(currentPR?.maYeuCau ?? -1);

                    return (
                      <div
                        key={q.maBaoGia}
                        className={`min-w-[290px] flex-1 rounded-[12px] p-[21px] flex flex-col justify-between transition-all duration-200 ${
                          isWinner
                            ? 'bg-[#f5f5ff] border-2 border-[#4f46e5] shadow-[0px_4px_12px_-2px_rgba(79,70,229,0.12),0px_2px_6px_-1px_rgba(79,70,229,0.08)]'
                            : hasWinner
                              ? 'bg-white border border-[#e2e8f0] opacity-55 hover:opacity-85 shadow-[0px_1px_1px_rgba(0,0,0,0.05)]'
                              : 'bg-white border border-[#e2e8f0] shadow-[0px_1px_1px_rgba(0,0,0,0.05)] hover:border-slate-300'
                        }`}
                      >
                        <div>
                          {/* Top Row: Quote ID + Status/Highlight Badge */}
                          <div className="flex items-start justify-between gap-2 min-h-[28px]">
                            <span
                              className={`text-[12px] leading-[16px] font-semibold tracking-[0.3px] tabular-nums ${
                                isWinner ? 'text-[#4f46e5]' : 'text-[#94a3b8]'
                              }`}
                            >
                              BG-{String(q.maBaoGia).padStart(4, '0')}
                            </span>

                            {isWinner ? (
                              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[12px] leading-[16px] font-semibold bg-[#4f46e5] text-white shadow-[0px_1px_1px_rgba(0,0,0,0.05)]">
                                <Check className="w-3.5 h-3.5" />
                                {prIdsWithPO.has(currentPR?.maYeuCau ?? -1) ? 'Đã chọn' : 'Đang chọn'}
                              </span>
                            ) : isLowest ? (
                              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[12px] leading-[16px] font-semibold bg-[#ecfdf5] border border-[#a7f3d0] text-[#059669]">
                                ★ Giá tốt nhất
                              </span>
                            ) : isHighestRated ? (
                              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[12px] leading-[16px] font-semibold bg-amber-50 border border-amber-200 text-amber-700">
                                ★ Đánh giá cao nhất
                              </span>
                            ) : null}
                          </div>

                          {/* Supplier Name */}
                          <h4
                            className="font-bold text-[16px] leading-[22px] text-[#0f172a] mt-2 min-h-[44px] line-clamp-2"
                            title={q.nhaCungCap?.tenNhaCungCap}
                          >
                            {q.nhaCungCap?.tenNhaCungCap}
                          </h4>

                          {/* Rating */}
                          {rank ? (
                            <div
                              title={`Chất lượng: ${rank.diemChatLuong.toFixed(1)} | Giá cả: ${rank.diemGiaCa.toFixed(1)} | Tiến độ: ${rank.diemTienDo.toFixed(1)}`}
                              className="inline-flex items-center gap-1.5 text-[12px] leading-[16px] mt-2 tabular-nums"
                            >
                              <span className="font-bold text-[#d97706]">★ {rank.tongDiem.toFixed(1)}</span>
                              <span className="text-[#64748b]">/ 10</span>
                            </div>
                          ) : (
                            <div className="text-[12px] text-[#94a3b8] mt-2">Chưa có đánh giá</div>
                          )}
                        </div>

                        <div>
                          <div className={`border-t my-4 ${isWinner ? 'border-[#e0e7ff]' : 'border-[#f1f5f9]'}`} />

                          {/* Price & Budget Comparison */}
                          <div>
                            <div className="text-[24px] leading-[32px] font-bold text-[#0f172a] tabular-nums tracking-[-0.6px]">
                              {formatCurrency(q.tongTienBaoGia)}
                            </div>
                            {budget > 0 && (
                              <div
                                className={`text-[13px] leading-[19.5px] font-medium mt-1 tabular-nums ${
                                  variance < 0
                                    ? 'text-[#16a34a]'
                                    : variance > 0
                                    ? 'text-[#dc2626]'
                                    : 'text-[#64748b]'
                                }`}
                              >
                                {variance < 0
                                  ? `↓ Rẻ hơn dự toán ${formatCurrency(Math.abs(variance))} (${pctLabel})`
                                  : variance > 0
                                  ? `↑ Cao hơn dự toán ${formatCurrency(variance)} (${pctLabel})`
                                  : 'Bằng dự toán (0%)'}
                              </div>
                            )}
                          </div>

                          {canSelect && !isWinner && (
                            <button
                              type="button"
                              onClick={() => setConfirmQuote(q)}
                              disabled={selectingId !== null}
                              className="mt-4 w-full h-9 rounded-[8px] text-[13px] font-medium bg-white hover:bg-indigo-50 text-[#4f46e5] border border-[#e2e8f0] hover:border-[#4f46e5] transition-colors cursor-pointer disabled:opacity-50"
                            >
                              Chọn báo giá
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* STEP 2: Detailed Line-Item Pricing Comparison Table */}
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-full bg-[#4f46e5] text-white text-[12px] font-bold inline-flex items-center justify-center shrink-0">
                      2
                    </span>
                    <h3 className="text-[18px] leading-[22.5px] font-bold text-[#0f172a]">
                      Chi tiết đơn giá từng mặt hàng
                    </h3>
                  </div>

                  {quotes.length > 3 && (
                    <button
                      type="button"
                      onClick={() => setShowAllInMatrix(prev => !prev)}
                      className="h-8 px-3 bg-white border border-[#e2e8f0] hover:bg-slate-50 text-[#334155] text-xs font-medium rounded-[8px] cursor-pointer"
                    >
                      {showAllInMatrix ? 'Chỉ hiện top 3' : `Hiện tất cả (${quotes.length})`}
                    </button>
                  )}
                </div>

                <div className="bg-white rounded-[12px] border border-[#e2e8f0] shadow-[0px_1px_2px_0px_rgba(0,0,0,0.05)] overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#e2e8f0] bg-white">
                          <th className="py-5 px-4 text-[12px] font-bold text-[#0f172a] min-w-[200px] sticky left-0 bg-white z-10">
                            Mặt hàng
                          </th>
                          <th className="py-5 px-3 text-center text-[12px] font-bold text-[#64748b] whitespace-nowrap">
                            SL
                          </th>
                          <th className="py-5 px-4 text-right text-[12px] font-bold text-[#0f172a] bg-[#fafafc] border-x border-[#e2e8f0] min-w-[150px] whitespace-nowrap">
                            Dự toán PR
                          </th>
                          {matrixQuotes.map((q) => (
                            <th
                              key={q.maBaoGia}
                              className={`py-3.5 px-4 text-right min-w-[200px] ${
                                q.duocLuaChon
                                  ? 'bg-[#f5f5ff] border-x border-[#d9dcf5]'
                                  : 'bg-white'
                              }`}
                            >
                              <div
                                className={`text-[12px] leading-[16px] truncate max-w-[240px] ml-auto ${
                                  q.duocLuaChon ? 'font-bold text-[#4f46e5]' : 'font-semibold text-[#0f172a]'
                                }`}
                                title={q.nhaCungCap?.tenNhaCungCap}
                              >
                                {q.nhaCungCap?.tenNhaCungCap}
                              </div>
                              <div
                                className={`text-[11px] leading-[16px] tabular-nums ${
                                  q.duocLuaChon ? 'font-semibold text-[#4f46e5]' : 'font-medium text-[#94a3b8]'
                                }`}
                              >
                                BG-{String(q.maBaoGia).padStart(4, '0')}
                              </div>
                            </th>
                          ))}
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-[#f1f5f9]">
                        {currentPR?.chiTietList?.map((prItem, idx) => {
                          const rowPrices = matrixQuotes.map((q) => {
                            const quoteItem = q.chiTietList?.find(
                              ci => ci.sanPham.maSanPham === prItem.sanPham.maSanPham
                            );
                            return quoteItem?.donGiaChao || 0;
                          });
                          const validPrices = rowPrices.filter((p) => p > 0);
                          const minUnitPrice = validPrices.length > 0 ? Math.min(...validPrices) : 0;

                          return (
                            <tr key={idx} className="group">
                              <td className="py-4 px-4 text-[14px] leading-[20px] font-medium text-[#0f172a] sticky left-0 bg-white z-10">
                                {prItem.sanPham.tenSanPham}
                              </td>
                              <td className="py-4 px-3 text-center text-[14px] leading-[20px] font-semibold tabular-nums text-[#0f172a]">
                                {prItem.soLuong}
                              </td>
                              <td className="py-4 px-4 text-right tabular-nums bg-[#fafafc] border-x border-[#e2e8f0]">
                                <div className="text-[14px] leading-[20px] font-semibold text-[#0f172a]">
                                  {formatCurrency(prItem.donGiaDuKien)}
                                </div>
                                <div className="text-[12px] leading-[16px] text-[#64748b] mt-0.5">
                                  = {formatCurrency((prItem.donGiaDuKien || 0) * prItem.soLuong)}
                                </div>
                              </td>
                              {matrixQuotes.map((q, qIdx) => {
                                const unitPrice = rowPrices[qIdx];
                                const isBestCell = matrixQuotes.length > 1 && minUnitPrice > 0 && unitPrice === minUnitPrice;

                                return (
                                  <td
                                    key={q.maBaoGia}
                                    className={`py-4 px-4 text-right tabular-nums ${
                                      q.duocLuaChon
                                        ? 'bg-[#f5f5ff] border-x border-[#d9dcf5]'
                                        : 'bg-white'
                                    }`}
                                  >
                                    <div className="flex items-center justify-end gap-1.5">
                                      {isBestCell && (
                                        <span className="px-[7px] py-[2px] rounded-[4px] bg-[#ecfdf5] text-[#059669] border border-[#a7f3d0] text-[11px] leading-[16px] font-semibold">
                                          ★ Tốt nhất
                                        </span>
                                      )}
                                      <span className="text-[14px] leading-[20px] font-bold text-[#0f172a]">
                                        {formatCurrency(unitPrice)}
                                      </span>
                                    </div>
                                    <div className="text-[12px] leading-[16px] text-[#64748b] mt-0.5">
                                      = {formatCurrency(unitPrice * prItem.soLuong)}
                                    </div>
                                  </td>
                                );
                              })}
                            </tr>
                          );
                        })}
                      </tbody>

                      <tfoot className="border-t border-[#e2e8f0] bg-white">
                        <tr>
                          <td colSpan={2} className="py-4 px-4 text-right text-[14px] font-bold text-[#0f172a] sticky left-0 bg-white z-10">
                            Tổng cộng:
                          </td>
                          <td className="py-4 px-4 text-right tabular-nums text-[14px] font-bold text-[#0f172a] bg-[#fafafc] border-x border-[#e2e8f0]">
                            {formatCurrency(currentPR?.tongTienDuKien)}
                          </td>
                          {matrixQuotes.map(q => (
                            <td
                              key={q.maBaoGia}
                              className={`py-4 px-4 text-right tabular-nums text-[14px] font-bold text-[#0f172a] ${
                                q.duocLuaChon
                                  ? 'bg-[#f5f5ff] border-x border-[#d9dcf5]'
                                  : 'bg-white'
                              }`}
                            >
                              {formatCurrency(q.tongTienBaoGia)}
                            </td>
                          ))}
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              </section>
            </div>
          )}
        </>
      )}

      {confirmQuote && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-[#e2e8f0]">
            <h3 className="text-[17px] font-bold text-[#0f172a]">
              Xác nhận chọn nhà cung cấp
            </h3>
            <p className="mt-2 text-[14px] text-[#475569] leading-relaxed">
              Bạn có chắc chắn muốn chọn nhà cung cấp{' '}
              <span className="font-semibold text-[#0f172a]">
                {confirmQuote.nhaCungCap?.tenNhaCungCap}
              </span>{' '}
              với tổng giá báo{' '}
              <span className="font-semibold text-[#4f46e5]">
                {formatCurrency(confirmQuote.tongTienBaoGia)}
              </span>{' '}
              không?
            </p>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmQuote(null)}
                className="px-4 py-2 rounded-lg border border-[#e2e8f0] text-[13px] font-medium text-[#475569] hover:bg-[#f8fafc] cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = confirmQuote.maBaoGia!;
                  setConfirmQuote(null);
                  handleChooseSupplier(id);
                }}
                className="px-4 py-2 rounded-lg bg-[#4f46e5] text-[13px] font-semibold text-white hover:bg-[#4338ca] cursor-pointer"
              >
                Xác nhận chọn
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
