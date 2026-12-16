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
      <div className="space-y-6" aria-busy="true" aria-label="Đang tải dữ liệu so sánh báo giá">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="h-7 w-48 bg-slate-200/70 rounded-lg" />
            <div className="h-4 w-80 max-w-full bg-slate-200/70 rounded-lg" />
          </div>
          <div className="h-10 w-72 bg-slate-200/70 rounded-lg" />
        </div>
        <div className="h-20 bg-white rounded-xl border border-slate-200" />
        <div className="h-64 bg-white rounded-xl border border-slate-200" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Toast Banner */}
      {banner && (
        <div
          role="status"
          className={`p-4 rounded-xl border flex items-center justify-between gap-3 ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-3">
            {banner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" strokeWidth={1.5} />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" strokeWidth={1.5} />
            )}
            <div>
              <div className="font-semibold text-sm">{banner.title}</div>
              {banner.desc && <div className="text-xs opacity-90 mt-1">{banner.desc}</div>}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            aria-label="Đóng thông báo"
            className="p-1 hover:bg-black/5 rounded-md cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600/30"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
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
            className="mt-1 p-2 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600/30"
          >
            <ArrowLeft className="w-4 h-4" strokeWidth={1.5} />
          </button>
          <div>
            <h1 className="text-2xl font-semibold text-slate-900 leading-8">
              So sánh báo giá
            </h1>
            <p className="text-sm text-slate-600 leading-5 mt-1">
              Xếp hạng các nhà cung cấp theo tổng giá chào và đối chiếu chi tiết từng mặt hàng để chốt thầu
            </p>
          </div>
        </div>
      </div>

      {/* Empty PR list state */}
      {prsWithQuotes.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center">
          <FileSpreadsheet className="w-8 h-8 text-slate-500 mx-auto mb-3" strokeWidth={1.5} />
          <h2 className="text-base font-semibold text-slate-900">Chưa có phiếu yêu cầu nào sẵn sàng so sánh</h2>
          <p className="text-sm text-slate-600 mt-1 max-w-md mx-auto">
            Phiếu yêu cầu cần được phê duyệt hoặc chuyển sang trạng thái chờ báo giá trước khi đối chiếu nhà cung cấp
          </p>
        </div>
      ) : (
        <>
          {/* Compact PR Context Bar */}
          {currentPR && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-[0_1px_2px_rgba(0,0,0,0.05)] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="min-w-0 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-2 text-xs leading-4 font-medium px-2 py-1 bg-slate-100 text-slate-700 rounded-md border border-slate-200 tabular-nums">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        currentPR.trangThai === 'DA_CHON_NCC' || currentPR.trangThai === 'DA_HOAN_THANH'
                          ? 'bg-emerald-600'
                          : 'bg-amber-500'
                      }`}
                    />
                    {formatPRCode(currentPR)}
                  </span>
                  <h2 className="font-semibold text-slate-900 text-lg leading-7 truncate">
                    {currentPR.tieuDe || 'Yêu cầu mua sắm thiết bị'}
                  </h2>
                </div>
                <div className="text-xs leading-4 text-slate-500 flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span>
                    Người tạo: <strong className="font-medium text-slate-900">{currentPR.nguoiYeuCau?.hoVaTen || '-'}</strong>
                    {currentPR.nguoiYeuCau?.phongBan ? ` (${currentPR.nguoiYeuCau.phongBan})` : ''}
                  </span>
                  <span className="text-slate-300" aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    Ngày tạo: <strong className="font-medium text-slate-900">{new Date(currentPR.ngayTao).toLocaleDateString('vi-VN')}</strong>
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 shrink-0">
                <div className="text-left sm:text-right">
                  <div className="text-xs font-medium text-slate-500 leading-4">Ngân sách dự toán</div>
                  <div className="text-2xl font-semibold text-slate-900 leading-8 tabular-nums mt-1">
                    {formatCurrency(currentPR.tongTienDuKien)}
                  </div>
                </div>

                {currentPR.trangThai === 'DA_CHON_NCC' && !prIdsWithPO.has(currentPR.maYeuCau ?? -1) && (
                  <button
                    type="button"
                    onClick={() => navigate(`/don-mua-hang?createPrId=${currentPR.maYeuCau}`)}
                    className="h-10 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-lg inline-flex items-center gap-2 transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer text-sm whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600/30"
                  >
                    <ShoppingBag className="w-4 h-4" strokeWidth={1.5} />
                    <span>Tạo đơn PO</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Main Comparison Area */}
          {loadingPR ? (
            <div className="h-72 bg-white rounded-xl border border-slate-200" aria-busy="true" />
          ) : quotes.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-12 text-center">
              <FileSpreadsheet className="w-8 h-8 text-slate-500 mx-auto mb-3" strokeWidth={1.5} />
              <h2 className="text-base font-semibold text-slate-900">Chưa có báo giá nào cho phiếu yêu cầu này</h2>
              <p className="text-sm text-slate-600 mt-1 max-w-md mx-auto">
                Vui lòng nhập ít nhất 1 báo giá từ nhà cung cấp để thực hiện đối chiếu
              </p>
              <button
                type="button"
                onClick={() => navigate('/bao-gia')}
                className="mt-4 h-9 px-4 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600/30"
              >
                Nhập báo giá ngay
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Vendor Ranking Cards */}
              <section className="space-y-4">
                <div className="flex items-baseline justify-between gap-3">
                  <div className="flex items-baseline gap-3">
                    <h3 className="text-base leading-6 font-semibold text-slate-900">
                      Chọn nhà cung cấp
                    </h3>
                    <span className="text-xs leading-4 text-slate-500 tabular-nums">
                      {quotes.length} báo giá
                    </span>
                  </div>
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
                        className={`min-w-[290px] flex-1 rounded-xl p-5 flex flex-col justify-between transition-[border-color,background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                          isWinner
                            ? 'bg-white border-2 border-indigo-600 shadow-[0_1px_2px_rgba(0,0,0,0.05)]'
                            : 'bg-white border border-slate-200 shadow-[0_1px_2px_rgba(0,0,0,0.05)] hover:border-slate-300'
                        }`}
                      >
                        <div>
                          {/* Top Row: Quote ID + Status/Highlight Badge */}
                          <div className="flex items-start justify-between gap-2 min-h-[24px]">
                            <span
                              className={`text-xs leading-4 font-medium tabular-nums ${
                                isWinner ? 'text-indigo-600' : 'text-slate-500'
                              }`}
                            >
                              BG-{String(q.maBaoGia).padStart(4, '0')}
                            </span>

                            {isWinner ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs leading-4 font-medium bg-indigo-600 text-white">
                                <Check className="w-3.5 h-3.5" strokeWidth={1.5} />
                                {prIdsWithPO.has(currentPR?.maYeuCau ?? -1) ? 'Đã chọn' : 'Đang chọn'}
                              </span>
                            ) : isLowest ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs leading-4 font-medium bg-emerald-50 border border-emerald-200 text-emerald-700">
                                Giá tốt nhất
                              </span>
                            ) : isHighestRated ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs leading-4 font-medium bg-amber-50 border border-amber-200 text-amber-700">
                                Đánh giá cao nhất
                              </span>
                            ) : null}
                          </div>

                          {/* Supplier Name */}
                          <h4
                            className="font-semibold text-base leading-6 text-slate-900 mt-2 min-h-[48px] line-clamp-2"
                            title={q.nhaCungCap?.tenNhaCungCap}
                          >
                            {q.nhaCungCap?.tenNhaCungCap}
                          </h4>

                          {/* Rating */}
                          {rank ? (
                            <div
                              title={`Chất lượng: ${rank.diemChatLuong.toFixed(1)} | Giá cả: ${rank.diemGiaCa.toFixed(1)} | Tiến độ: ${rank.diemTienDo.toFixed(1)}`}
                              className="inline-flex items-center gap-1.5 text-xs leading-4 mt-2 tabular-nums"
                            >
                              <Star className="w-4 h-4 text-amber-500 shrink-0" strokeWidth={1.5} />
                              <span className="font-semibold text-slate-900">{rank.tongDiem.toFixed(1)}</span>
                              <span className="text-slate-500">/ 10</span>
                            </div>
                          ) : (
                            <div className="text-xs leading-4 text-slate-500 mt-2">Chưa có đánh giá</div>
                          )}
                        </div>

                        <div>
                          <div className="border-t border-slate-100 my-4" />

                          {/* Price & Budget Comparison */}
                          <div>
                            <div className="text-2xl leading-8 font-semibold text-slate-900 tabular-nums">
                              {formatCurrency(q.tongTienBaoGia)}
                            </div>

                            {budget > 0 && (
                              <div
                                className={`text-xs leading-4 font-medium mt-1 tabular-nums ${
                                  variance < 0
                                    ? 'text-emerald-700'
                                    : variance > 0
                                    ? 'text-rose-600'
                                    : 'text-slate-600'
                                }`}
                              >
                                {variance < 0
                                  ? `-${formatCurrency(Math.abs(variance))} (${pctLabel}) so với dự toán`
                                  : variance > 0
                                  ? `+${formatCurrency(variance)} (${pctLabel}) so với dự toán`
                                  : 'Bằng dự toán (0%)'}
                              </div>
                            )}
                          </div>

                          {canSelect && !isWinner && (
                            <button
                              type="button"
                              onClick={() => setConfirmQuote(q)}
                              disabled={selectingId !== null}
                              className="mt-4 w-full h-9 rounded-lg text-sm font-medium bg-white hover:bg-indigo-50/60 text-indigo-600 border border-slate-200 hover:border-indigo-600 transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600/30"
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

              {/* Detailed Line-Item Pricing Comparison Table */}
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-4">
                    <h3 className="text-base leading-6 font-semibold text-slate-900">
                      Chi tiết đơn giá từng mặt hàng
                    </h3>
                    {matrixQuotes.length > 1 && (
                      <span className="inline-flex items-center gap-2 text-xs leading-4 text-slate-500">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 shrink-0" />
                        <span>Đơn giá thấp nhất</span>
                      </span>
                    )}
                  </div>

                  {quotes.length > 3 && (
                    <button
                      type="button"
                      onClick={() => setShowAllInMatrix(prev => !prev)}
                      className="h-8 px-3 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-medium rounded-lg transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600/30"
                    >
                      {showAllInMatrix ? 'Chỉ hiện top 3' : `Hiện tất cả (${quotes.length})`}
                    </button>
                  )}
                </div>

                <div className="bg-white rounded-xl border border-slate-200 shadow-[0_1px_2px_rgba(0,0,0,0.05)] overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-white">
                          <th className="py-4 px-4 text-xs font-medium text-slate-500 min-w-[200px] sticky left-0 bg-white z-10">
                            Mặt hàng
                          </th>
                          <th className="py-4 px-3 text-center text-xs font-medium text-slate-500 whitespace-nowrap">
                            SL
                          </th>
                          <th className="py-4 px-4 text-right text-xs font-medium text-slate-600 bg-slate-50/70 border-x border-slate-200 min-w-[150px] whitespace-nowrap">
                            Dự toán
                          </th>
                          {matrixQuotes.map((q) => (
                            <th
                              key={q.maBaoGia}
                              className={`py-3 px-4 text-right min-w-[200px] ${
                                q.duocLuaChon
                                  ? 'bg-indigo-50/30 border-x border-indigo-200/80'
                                  : 'bg-white'
                              }`}
                            >
                              <div
                                className={`text-xs leading-4 truncate max-w-[240px] ml-auto font-semibold ${
                                  q.duocLuaChon ? 'text-indigo-600' : 'text-slate-900'
                                }`}
                                title={q.nhaCungCap?.tenNhaCungCap}
                              >
                                {q.nhaCungCap?.tenNhaCungCap}
                              </div>
                              <div
                                className={`text-xs leading-4 tabular-nums font-normal mt-0.5 ${
                                  q.duocLuaChon ? 'text-indigo-600' : 'text-slate-500'
                                }`}
                              >
                                BG-{String(q.maBaoGia).padStart(4, '0')}
                              </div>
                            </th>
                          ))}
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-slate-100">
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
                            <tr key={idx} className="group hover:bg-slate-50/50 transition-colors duration-150">
                              <td className="py-4 px-4 text-sm leading-5 font-medium text-slate-900 sticky left-0 bg-white group-hover:bg-slate-50/50 z-10">
                                {prItem.sanPham.tenSanPham}
                              </td>
                              <td className="py-4 px-3 text-center text-sm leading-5 font-medium tabular-nums text-slate-900">
                                {prItem.soLuong}
                              </td>
                              <td className="py-4 px-4 text-right tabular-nums bg-slate-50/70 border-x border-slate-200">
                                <div className="text-sm leading-5 font-medium text-slate-900">
                                  {formatCurrency(prItem.donGiaDuKien)}
                                </div>
                                <div className="text-xs leading-4 text-slate-500 mt-0.5">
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
                                        ? 'bg-indigo-50/30 border-x border-indigo-200/80'
                                        : 'bg-white group-hover:bg-slate-50/50'
                                    }`}
                                  >
                                    <div className="inline-flex items-center justify-end gap-2">
                                      {isBestCell && (
                                        <span
                                          className="w-1.5 h-1.5 rounded-full bg-emerald-600 shrink-0"
                                          title="Đơn giá thấp nhất"
                                        />
                                      )}
                                      <span
                                        className={`text-sm leading-5 font-semibold ${
                                          isBestCell ? 'text-emerald-700' : 'text-slate-900'
                                        }`}
                                      >
                                        {formatCurrency(unitPrice)}
                                      </span>
                                    </div>
                                    <div className="text-xs leading-4 text-slate-500 mt-0.5">
                                      = {formatCurrency(unitPrice * prItem.soLuong)}
                                    </div>
                                  </td>
                                );
                              })}
                            </tr>
                          );
                        })}
                      </tbody>

                      <tfoot className="border-t border-slate-200 bg-white">
                        <tr>
                          <td colSpan={2} className="py-4 px-4 text-right text-sm font-semibold text-slate-900 sticky left-0 bg-white z-10">
                            Tổng cộng
                          </td>
                          <td className="py-4 px-4 text-right tabular-nums text-sm font-semibold text-slate-900 bg-slate-50/70 border-x border-slate-200">
                            {formatCurrency(currentPR?.tongTienDuKien)}
                          </td>
                          {matrixQuotes.map(q => (
                            <td
                              key={q.maBaoGia}
                              className={`py-4 px-4 text-right tabular-nums text-sm font-semibold ${
                                q.duocLuaChon
                                  ? 'bg-indigo-50/30 border-x border-indigo-200/80 text-indigo-700'
                                  : 'bg-white text-slate-900'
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-[0_8px_24px_rgba(0,0,0,0.06)] border border-slate-200">
            <h3 className="text-base font-semibold text-slate-900">
              Xác nhận chọn nhà cung cấp
            </h3>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Bạn có chắc chắn muốn chọn nhà cung cấp{' '}
              <span className="font-semibold text-slate-900">
                {confirmQuote.nhaCungCap?.tenNhaCungCap}
              </span>{' '}
              với tổng giá báo{' '}
              <span className="font-semibold text-indigo-600 tabular-nums">
                {formatCurrency(confirmQuote.tongTienBaoGia)}
              </span>{' '}
              không?
            </p>
            <div className="mt-5 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmQuote(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-600 hover:bg-slate-50 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600/30"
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
                className="px-4 py-2 rounded-lg bg-indigo-600 text-sm font-medium text-white hover:bg-indigo-700 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600/30"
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
