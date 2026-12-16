import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FileSpreadsheet, Plus, Search, Pencil, Trash2, X, CheckCircle2,
  AlertTriangle, ChevronDown, ChevronUp, ArrowRight
} from 'lucide-react';
import api from '../services/api';
import { BaoGia, NhaCungCap, YeuCauMuaSam, SanPham } from '../types';
import { useAuth } from '../context/AuthContext';
import { formatPRCode } from '../utils/prCode';

interface QuotationsPageProps {
  onBreadcrumbChange?: (sub?: string, show?: boolean) => void;
}

type FilterTab = 'all' | 'pending' | 'selected';

interface PRGroup {
  pr: YeuCauMuaSam;
  quotes: BaoGia[];
  hasSelected: boolean; // Chỉ tính là Đã chốt NCC khi đã lập xong đơn PO
  hasChosenQuote: boolean; // Đã bấm chọn NCC ở màn So sánh nhưng chưa lập PO
  lowestTotal: number | null;
}

export const QuotationsPage: React.FC<QuotationsPageProps> = ({ onBreadcrumbChange }) => {
  const { currentUser } = useAuth();
  const navigate = useNavigate();

  const [quotes, setQuotes] = useState<BaoGia[]>([]);
  const [suppliers, setSuppliers] = useState<NhaCungCap[]>([]);
  const [eligiblePRs, setEligiblePRs] = useState<YeuCauMuaSam[]>([]);
  const [poPrIds, setPoPrIds] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState<boolean>(true);

  const [search, setSearch] = useState<string>('');
  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [expandedQuoteId, setExpandedQuoteId] = useState<number | null>(null);
  const [expandedPrIds, setExpandedPrIds] = useState<Set<number>>(new Set());
  const [currentPage, setCurrentPage] = useState<number>(1);
  const PAGE_SIZE = 10;

  const togglePrExpand = (prId?: number) => {
    if (!prId) return;
    setExpandedPrIds(prev => {
      const next = new Set(prev);
      if (next.has(prId)) next.delete(prId);
      else next.add(prId);
      return next;
    });
  };

  // Modal / Form state
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingQuote, setEditingQuote] = useState<BaoGia | null>(null);
  const [selectedPRId, setSelectedPRId] = useState<number | ''>('');
  const [selectedSupplierId, setSelectedSupplierId] = useState<number | ''>('');
  const [quoteItems, setQuoteItems] = useState<{
    sanPham: SanPham;
    soLuong: number;
    donGiaDuKien: number;
    donGiaChao: number;
  }[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [deleteConfirmQuote, setDeleteConfirmQuote] = useState<BaoGia | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; title: string; desc?: string } | null>(null);

  useEffect(() => {
    if (onBreadcrumbChange) {
      onBreadcrumbChange('Yêu cầu báo giá', false);
    }
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [quotesRes, suppliersRes, prsRes, posRes] = await Promise.all([
        api.get<BaoGia[]>('/bao-gia'),
        api.get<NhaCungCap[]>('/nha-cung-cap'),
        api.get<YeuCauMuaSam[]>('/yeu-cau-mua-sam'),
        api.get<any[]>('/don-mua-hang').catch(() => ({ data: [] }))
      ]);
      setQuotes(quotesRes.data);
      setSuppliers(suppliersRes.data);

      const createdPoPrIds = new Set<number>();
      (posRes.data || []).forEach((po: any) => {
        if (po?.yeuCauMuaSam?.maYeuCau != null && po.trangThai !== 'DA_HUY') {
          createdPoPrIds.add(Number(po.yeuCauMuaSam.maYeuCau));
        }
      });
      setPoPrIds(createdPoPrIds);

      const eligible = prsRes.data.filter(pr =>
        pr.trangThai === 'DA_DUYET' || pr.trangThai === 'CHO_BAO_GIA' || pr.trangThai === 'DA_CHON_NCC'
      );
      setEligiblePRs(eligible);
    } catch (err: any) {
      console.error(err);
      showBanner('error', 'Không thể tải dữ liệu báo giá', err.message || 'Vui lòng kiểm tra kết nối máy chủ.');
    } finally {
      setLoading(false);
    }
  };

  const showBanner = (type: 'success' | 'error', title: string, desc?: string) => {
    setBanner({ type, title, desc });
    setTimeout(() => setBanner(null), 4500);
  };

  const formatCurrencyNumber = (val: number) => {
    return new Intl.NumberFormat('vi-VN').format(Math.round(val));
  };

  const formatCurrency = (val: number) => {
    return `${formatCurrencyNumber(val)} đ`;
  };

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return '-';
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
    } catch {
      return dateStr;
    }
  };

  // Group quotes by PR so users see everything organized by purchase request
  const prGroups = useMemo<PRGroup[]>(() => {
    const map = new Map<number, { pr: YeuCauMuaSam; quotes: BaoGia[] }>();

    // Seed with eligible PRs so PRs still awaiting quotes are visible too
    eligiblePRs.forEach(pr => {
      if (pr.maYeuCau != null) {
        map.set(pr.maYeuCau, { pr, quotes: [] });
      }
    });

    // Attach all quotes to their parent PR
    quotes.forEach(q => {
      const prId = q.yeuCauMuaSam?.maYeuCau;
      if (prId == null) return;
      const existing = map.get(prId);
      if (existing) {
        existing.quotes.push(q);
      } else {
        map.set(prId, { pr: q.yeuCauMuaSam, quotes: [q] });
      }
    });

    const groups: PRGroup[] = Array.from(map.values()).map(({ pr, quotes: groupQuotes }) => {
      const sortedQuotes = [...groupQuotes].sort((a, b) => {
        if (a.duocLuaChon !== b.duocLuaChon) return a.duocLuaChon ? -1 : 1;
        return a.tongTienBaoGia - b.tongTienBaoGia;
      });
      const hasChosenQuote = sortedQuotes.some(q => q.duocLuaChon);
      const hasSelected = Boolean(pr.maYeuCau != null && poPrIds.has(Number(pr.maYeuCau)));
      const lowestTotal = sortedQuotes.length > 0
        ? Math.min(...sortedQuotes.map(q => q.tongTienBaoGia))
        : null;

      return { pr, quotes: sortedQuotes, hasSelected, hasChosenQuote, lowestTotal };
    });

    // Put PRs waiting for selection/quotes first, finalized PRs below; newest PR first within each group
    return groups.sort((a, b) => {
      if (a.hasSelected !== b.hasSelected) return a.hasSelected ? 1 : -1;
      return (b.pr.maYeuCau || 0) - (a.pr.maYeuCau || 0);
    });
  }, [eligiblePRs, quotes, poPrIds]);

  const tabCounts = useMemo(() => {
    const all = prGroups.length;
    const pending = prGroups.filter(g => !g.hasSelected).length;
    const selected = prGroups.filter(g => g.hasSelected).length;
    return { all, pending, selected };
  }, [prGroups]);

  const filteredGroups = useMemo(() => {
    const query = search.trim().toLowerCase();
    return prGroups.filter(group => {
      if (activeTab === 'pending' && group.hasSelected) return false;
      if (activeTab === 'selected' && !group.hasSelected) return false;

      if (!query) return true;

      const prCode = `PR-${String(group.pr.maYeuCau).padStart(4, '0')}`.toLowerCase();
      const prTitle = (group.pr.tieuDe || '').toLowerCase();
      const matchPR = prCode.includes(query) || prTitle.includes(query);
      const matchQuote = group.quotes.some(q => {
        const bgCode = `BG-${String(q.maBaoGia).padStart(4, '0')}`.toLowerCase();
        const suppName = (q.nhaCungCap?.tenNhaCungCap || '').toLowerCase();
        return bgCode.includes(query) || suppName.includes(query);
      });

      return matchPR || matchQuote;
    });
  }, [prGroups, activeTab, search]);

  const handleSelectPR = (prId: number | '') => {
    setSelectedPRId(prId);
    if (!prId) {
      setQuoteItems([]);
      return;
    }
    const targetPR = eligiblePRs.find(p => p.maYeuCau === prId);
    if (targetPR && targetPR.chiTietList) {
      setQuoteItems(targetPR.chiTietList.map(item => ({
        sanPham: item.sanPham,
        soLuong: item.soLuong,
        donGiaDuKien: item.donGiaDuKien || 0,
        donGiaChao: item.donGiaDuKien || 0
      })));
    } else {
      setQuoteItems([]);
    }
  };

  const handleOpenCreate = (preselectedPrId?: number) => {
    setEditingQuote(null);
    setSelectedSupplierId('');
    setFormError(null);
    if (preselectedPrId) {
      handleSelectPR(preselectedPrId);
    } else {
      setSelectedPRId('');
      setQuoteItems([]);
    }
    setIsModalOpen(true);
  };

  const handleOpenEdit = (q: BaoGia) => {
    if (q.duocLuaChon) {
      showBanner('error', 'Không thể chỉnh sửa', 'Báo giá này đã được chốt lựa chọn.');
      return;
    }
    const parentPR = eligiblePRs.find(p => p.maYeuCau === q.yeuCauMuaSam?.maYeuCau);
    setEditingQuote(q);
    setSelectedPRId(q.yeuCauMuaSam?.maYeuCau || '');
    setSelectedSupplierId(q.nhaCungCap?.maNhaCungCap || '');
    setQuoteItems(
      (q.chiTietList || []).map(it => {
        const prItem = parentPR?.chiTietList?.find(p => p.sanPham?.maSanPham === it.sanPham?.maSanPham);
        return {
          sanPham: it.sanPham,
          soLuong: it.soLuong,
          donGiaDuKien: prItem?.donGiaDuKien || 0,
          donGiaChao: it.donGiaChao
        };
      })
    );
    setFormError(null);
    setIsModalOpen(true);
  };

  const calculateTotal = useMemo(() => {
    return quoteItems.reduce((sum, item) => sum + (item.soLuong * item.donGiaChao), 0);
  }, [quoteItems]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!selectedPRId) {
      setFormError('Vui lòng chọn phiếu yêu cầu mua sắm.');
      return;
    }
    if (!selectedSupplierId) {
      setFormError('Vui lòng chọn nhà cung cấp gửi báo giá.');
      return;
    }
    if (quoteItems.length === 0) {
      setFormError('Không có sản phẩm nào trong báo giá.');
      return;
    }

    for (const item of quoteItems) {
      if (item.donGiaChao <= 0) {
        setFormError(`Đơn giá chào của "${item.sanPham.tenSanPham}" phải lớn hơn 0.`);
        return;
      }
    }

    setSubmitting(true);
    try {
      const payload = {
        maYeuCau: selectedPRId,
        maNhaCungCap: selectedSupplierId,
        maNguoiDung: currentUser?.maNguoiDung,
        chiTietList: quoteItems.map(it => ({
          maSanPham: it.sanPham.maSanPham,
          soLuong: it.soLuong,
          donGiaChao: it.donGiaChao
        }))
      };

      if (editingQuote) {
        await api.put(`/bao-gia/${editingQuote.maBaoGia}`, payload);
        showBanner('success', 'Cập nhật báo giá thành công', `Đã lưu báo giá BG-${String(editingQuote.maBaoGia).padStart(4, '0')}.`);
      } else {
        await api.post('/bao-gia', payload);
        showBanner('success', 'Nhập báo giá thành công', 'Báo giá nhà cung cấp đã được lưu.');
      }

      setIsModalOpen(false);
      loadData();
    } catch (err: any) {
      console.error(err);
      setFormError(err.response?.data || 'Đã có lỗi xảy ra khi lưu báo giá.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteConfirmQuote) return;
    try {
      await api.delete(`/bao-gia/${deleteConfirmQuote.maBaoGia}`);
      showBanner('success', 'Xóa thành công', `Đã xóa báo giá BG-${String(deleteConfirmQuote.maBaoGia).padStart(4, '0')}.`);
      setDeleteConfirmQuote(null);
      if (expandedQuoteId === deleteConfirmQuote.maBaoGia) {
        setExpandedQuoteId(null);
      }
      loadData();
    } catch (err: any) {
      showBanner('error', 'Không thể xóa báo giá', err.response?.data || err.message);
      setDeleteConfirmQuote(null);
    }
  };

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
            aria-label="Đóng thông báo"
            onClick={() => setBanner(null)}
            className="p-1 hover:bg-black/5 rounded-md cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600/30"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 leading-8">
            Yêu cầu báo giá
          </h1>
          <p className="text-sm text-slate-600 leading-5 mt-1">
            Quản lý báo giá theo từng phiếu mua sắm để dễ đối chiếu và chọn nhà cung cấp
          </p>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center bg-slate-100 p-1 rounded-xl self-start max-w-full">
          {[
            { id: 'all' as FilterTab, label: 'Tất cả', count: tabCounts.all },
            { id: 'pending' as FilterTab, label: 'Chờ lập PO', count: tabCounts.pending },
            { id: 'selected' as FilterTab, label: 'Đã chốt NCC', count: tabCounts.selected },
          ].map(tab => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-sm leading-5 inline-flex items-center gap-2 cursor-pointer whitespace-nowrap transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600/30 ${
                  isActive
                    ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(0,0,0,0.05)] font-semibold'
                    : 'text-slate-600 hover:text-slate-900 font-medium'
                }`}
              >
                <span>{tab.label}</span>
                <span className={`text-xs leading-4 tabular-nums ${
                  isActive ? 'text-indigo-600 font-semibold' : 'text-slate-500 font-normal'
                }`}>
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.5} />
          <input
            type="text"
            aria-label="Tìm theo mã phiếu, tên phiếu hoặc nhà cung cấp"
            placeholder="Tìm mã PR, tên phiếu, NCC"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full h-10 pl-10 pr-8 bg-white border border-slate-200 rounded-lg shadow-[0_1px_2px_rgba(0,0,0,0.05)] text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-600/20 focus:border-indigo-600"
          />
          {search && (
            <button
              type="button"
              aria-label="Xóa từ khóa tìm kiếm"
              onClick={() => setSearch('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" strokeWidth={1.5} />
            </button>
          )}
        </div>
      </div>

      {/* PR-Grouped Content */}
      {loading ? (
        <div className="space-y-4">
          {[1, 2].map(i => (
            <div key={i} className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="h-5 w-64 bg-slate-200/70 rounded-lg" />
                <div className="h-8 w-32 bg-slate-100 rounded-lg" />
              </div>
              <div className="h-12 bg-slate-100 rounded-lg" />
              <div className="h-12 bg-slate-100 rounded-lg" />
            </div>
          ))}
        </div>
      ) : filteredGroups.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 py-12 px-6 text-center">
          <div className="max-w-md mx-auto flex flex-col items-center">
            <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-600 mb-3">
              <FileSpreadsheet className="w-5 h-5" strokeWidth={1.5} />
            </div>
            {prGroups.length === 0 ? (
              <>
                <h2 className="text-base font-semibold text-slate-900">Chưa có phiếu yêu cầu nào cần báo giá</h2>
                <p className="text-sm text-slate-600 mt-1">
                  Khi có phiếu yêu cầu mua sắm được duyệt, bạn có thể nhập báo giá từ các nhà cung cấp tại đây
                </p>
              </>
            ) : (
              <>
                <h2 className="text-base font-semibold text-slate-900">Không tìm thấy kết quả phù hợp</h2>
                <p className="text-sm text-slate-600 mt-1">
                  Thử đổi từ khóa tìm kiếm hoặc chuyển sang tab Tất cả
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setActiveTab('all');
                  }}
                  className="mt-4 px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-medium rounded-lg transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600/30"
                >
                  Đặt lại bộ lọc
                </button>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredGroups
            .slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
            .map(({ pr, quotes: groupQuotes, hasSelected, hasChosenQuote }) => {
            const prCode = formatPRCode(pr);
            const isPrExpanded = expandedPrIds.has(pr.maYeuCau ?? -1);
            return (
              <section
                key={pr.maYeuCau}
                className="bg-white rounded-xl border border-slate-200 shadow-[0_1px_2px_rgba(0,0,0,0.05)] overflow-hidden"
              >
                {/* PR Header Area */}
                <div
                  className={`bg-white px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                    isPrExpanded ? 'border-b border-slate-200' : ''
                  }`}
                >
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs leading-4 font-medium px-2 py-1 bg-slate-100 border border-slate-200 text-slate-700 rounded-md tabular-nums">
                        {prCode}
                      </span>
                      <h2
                        onClick={() => {
                          if (groupQuotes.length > 0 && pr.maYeuCau) {
                            navigate(`/so-sanh-bao-gia?prId=${pr.maYeuCau}`);
                          }
                        }}
                        className={`text-base leading-6 font-semibold text-slate-900 truncate ${
                          groupQuotes.length > 0 && pr.maYeuCau
                            ? 'cursor-pointer hover:text-indigo-600 transition-colors duration-150'
                            : ''
                        }`}
                      >
                        {pr.tieuDe || 'Phiếu yêu cầu mua sắm'}
                      </h2>
                    </div>

                    <div className="text-xs leading-4 text-slate-500 flex flex-wrap items-center gap-y-1">
                      <span className="inline-flex items-center gap-2">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            hasSelected ? 'bg-emerald-600' : 'bg-amber-500'
                          }`}
                        />
                        <span className="font-medium text-slate-900">
                          {hasSelected
                            ? 'Đã chốt NCC'
                            : hasChosenQuote
                            ? 'Chờ lập PO'
                            : groupQuotes.length > 0
                            ? 'Chờ chọn'
                            : 'Chưa có báo giá'}
                        </span>
                      </span>
                      <span className="text-slate-300 px-2" aria-hidden="true">·</span>
                      <span>
                        Dự toán:{' '}
                        <strong className="font-semibold text-slate-900 tabular-nums">
                          {formatCurrency(pr.tongTienDuKien)}
                        </strong>
                      </span>
                      {pr.nguoiYeuCau?.phongBan && (
                        <>
                          <span className="text-slate-300 px-2" aria-hidden="true">·</span>
                          <span>
                            Phòng ban:{' '}
                            <strong className="font-medium text-slate-900">
                              {pr.nguoiYeuCau.phongBan}
                            </strong>
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        togglePrExpand(pr.maYeuCau);
                      }}
                      className="h-8 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs leading-4 font-medium px-3 rounded-lg inline-flex items-center gap-2 cursor-pointer whitespace-nowrap transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600/30"
                    >
                      <span>{isPrExpanded ? 'Thu gọn NCC' : `Xem NCC (${groupQuotes.length})`}</span>
                      {isPrExpanded ? (
                        <ChevronUp className="w-4 h-4 text-slate-500" strokeWidth={1.5} />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-500" strokeWidth={1.5} />
                      )}
                    </button>
                    {!hasSelected && pr.trangThai !== 'DA_CHON_NCC' && pr.trangThai !== 'DA_HOAN_THANH' && pr.maYeuCau && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenCreate(pr.maYeuCau);
                        }}
                        className="h-8 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs leading-4 font-medium px-3 rounded-lg inline-flex items-center gap-2 cursor-pointer whitespace-nowrap transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600/30"
                      >
                        <Plus className="w-4 h-4 text-slate-500" strokeWidth={1.5} />
                        <span>Thêm báo giá</span>
                      </button>
                    )}
                    {groupQuotes.length > 0 && pr.maYeuCau && (
                      <button
                        type="button"
                        onClick={() => navigate(`/so-sanh-bao-gia?prId=${pr.maYeuCau}`)}
                        className="text-xs leading-4 font-semibold text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600/30 rounded-md px-1 py-1"
                      >
                        <span>{hasSelected || pr.trangThai === 'DA_CHON_NCC' || pr.trangThai === 'DA_HOAN_THANH' ? 'Xem so sánh' : 'So sánh & Chọn NCC'}</span>
                        <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
                      </button>
                    )}
                  </div>
                </div>

                {/* Quotes Table for this PR (Collapsible) */}
                <div
                  className={`grid transition-[grid-template-rows,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    isPrExpanded
                      ? 'grid-rows-[1fr] opacity-100'
                      : 'grid-rows-[0fr] opacity-0'
                  }`}
                >
                  <div className="overflow-hidden">
                {groupQuotes.length === 0 ? (
                  <div className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm text-slate-600">
                    <span>Chưa có nhà cung cấp nào gửi báo giá cho phiếu này</span>
                    {pr.maYeuCau && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenCreate(pr.maYeuCau);
                        }}
                        className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
                      >
                        <span>Nhập báo giá đầu tiên</span>
                        <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50/70 border-b border-slate-200 text-slate-500 text-xs leading-4 font-medium">
                          <th className="px-5 py-3">Nhà cung cấp</th>
                          <th className="px-5 py-3 whitespace-nowrap">Ngày báo giá</th>
                          <th className="px-5 py-3 whitespace-nowrap">Giá chào</th>
                          <th className="px-5 py-3 text-right whitespace-nowrap">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {groupQuotes.map((q) => {
                          const bgCode = `BG-${String(q.maBaoGia).padStart(4, '0')}`;
                          const isExpanded = expandedQuoteId === q.maBaoGia;

                          return (
                            <React.Fragment key={q.maBaoGia}>
                              <tr className="hover:bg-slate-50/50 transition-colors duration-150">
                                <td className="px-5 py-3">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-medium text-sm leading-5 text-slate-900">
                                      {q.nhaCungCap?.tenNhaCungCap || 'Nhà cung cấp'}
                                    </span>
                                  </div>
                                </td>
                                <td className="px-5 py-3 text-sm leading-5 text-slate-600 tabular-nums whitespace-nowrap">
                                  {formatDate(q.ngayBaoGia)}
                                </td>
                                <td className="px-5 py-3 text-sm leading-5 font-semibold text-slate-900 whitespace-nowrap tabular-nums">
                                  {formatCurrency(q.tongTienBaoGia)}
                                </td>
                                <td className="px-5 py-3 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center justify-end gap-3">
                                    <button
                                      type="button"
                                      onClick={() => setExpandedQuoteId(isExpanded ? null : (q.maBaoGia ?? null))}
                                      className="text-xs leading-4 font-medium text-slate-600 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer transition-colors duration-150"
                                    >
                                      <span>Chi tiết</span>
                                      {isExpanded ? <ChevronUp className="w-4 h-4" strokeWidth={1.5} /> : <ChevronDown className="w-4 h-4" strokeWidth={1.5} />}
                                    </button>

                                    {!hasSelected && pr.trangThai !== 'DA_CHON_NCC' && pr.trangThai !== 'DA_HOAN_THANH' && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => handleOpenEdit(q)}
                                          aria-label={`Chỉnh sửa ${bgCode}`}
                                          title="Chỉnh sửa báo giá"
                                          className="text-slate-500 hover:text-indigo-600 cursor-pointer transition-colors duration-150"
                                        >
                                          <Pencil className="w-4 h-4" strokeWidth={1.5} />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setDeleteConfirmQuote(q)}
                                          aria-label={`Xóa ${bgCode}`}
                                          title="Xóa báo giá"
                                          className="text-slate-500 hover:text-rose-700 cursor-pointer transition-colors duration-150"
                                        >
                                          <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                                        </button>
                                      </>
                                    )}
                                  </div>
                                </td>
                              </tr>

                              {isExpanded && (
                                <tr>
                                  <td colSpan={4} className="px-5 pb-4 pt-1 bg-white">
                                    <div className="border border-slate-200 rounded-lg overflow-hidden bg-slate-50/50">
                                      <table className="w-full text-left text-xs">
                                        <thead className="bg-slate-50/70 text-slate-500 border-b border-slate-200">
                                          <tr>
                                            <th className="py-2 px-3 font-medium">Mặt hàng</th>
                                            <th className="py-2 px-3 text-center font-medium">ĐVT</th>
                                            <th className="py-2 px-3 text-right font-medium">Số lượng</th>
                                            <th className="py-2 px-3 text-right font-medium">Đơn giá chào</th>
                                            <th className="py-2 px-3 text-right font-medium">Thành tiền</th>
                                          </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100 bg-white">
                                          {(q.chiTietList || []).map((item, idx) => (
                                            <tr key={idx}>
                                              <td className="py-2 px-3 font-medium text-slate-900">
                                                {item.sanPham?.tenSanPham || '-'}
                                              </td>
                                              <td className="py-2 px-3 text-center text-slate-600">
                                                {item.sanPham?.donViTinh || 'Chiếc'}
                                              </td>
                                              <td className="py-2 px-3 text-right tabular-nums text-slate-700">
                                                {item.soLuong}
                                              </td>
                                              <td className="py-2 px-3 text-right tabular-nums text-slate-700">
                                                {formatCurrency(item.donGiaChao)}
                                              </td>
                                              <td className="py-2 px-3 text-right tabular-nums font-semibold text-slate-900">
                                                {formatCurrency(item.thanhTien ?? item.soLuong * item.donGiaChao)}
                                              </td>
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </React.Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
                  </div>
                </div>
              </section>
            );
          })}

          {filteredGroups.length > PAGE_SIZE && (() => {
            const totalPages = Math.ceil(filteredGroups.length / PAGE_SIZE);
            const startIdx = (currentPage - 1) * PAGE_SIZE + 1;
            const endIdx = Math.min(currentPage * PAGE_SIZE, filteredGroups.length);
            return (
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 text-xs text-slate-500">
                <span className="tabular-nums">
                  Hiển thị <strong className="font-medium text-slate-700">{startIdx}–{endIdx}</strong> trong{' '}
                  <strong className="font-medium text-slate-700">{filteredGroups.length}</strong> phiếu
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={currentPage === 1}
                    onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 font-medium hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    Trước
                  </button>
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
                    <button
                      key={page}
                      type="button"
                      onClick={() => setCurrentPage(page)}
                      className={`px-3 py-1.5 rounded-lg border font-medium tabular-nums cursor-pointer ${
                        currentPage === page
                          ? 'bg-indigo-600 border-indigo-600 text-white'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {page}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={currentPage === totalPages}
                    onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 font-medium hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    Sau
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* Modal: Nhập / Sửa Báo Giá */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="bg-white w-full max-w-2xl rounded-xl border border-slate-200 shadow-[0_8px_24px_rgba(0,0,0,0.06)] overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70 shrink-0">
              <h2 className="text-base font-semibold text-slate-900">
                {editingQuote ? `Chỉnh sửa báo giá BG-${String(editingQuote.maBaoGia).padStart(4, '0')}` : 'Nhập báo giá từ nhà cung cấp'}
              </h2>
              <button
                type="button"
                aria-label="Đóng hộp thoại"
                onClick={() => setIsModalOpen(false)}
                className="p-1 text-slate-500 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4 overflow-y-auto flex-1">
              {formError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Phiếu yêu cầu mua sắm *
                  </label>
                  <select
                    disabled={!!editingQuote}
                    value={selectedPRId}
                    onChange={(e) => handleSelectPR(e.target.value ? Number(e.target.value) : '')}
                    className="w-full h-10 px-3 bg-white border border-slate-200 rounded-lg text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-600/20 focus:border-indigo-600 disabled:bg-slate-50 truncate"
                  >
                    <option value="">Chọn phiếu yêu cầu</option>
                    {(editingQuote ? eligiblePRs : eligiblePRs.filter(pr => pr.trangThai !== 'DA_CHON_NCC')).map(pr => (
                      <option key={pr.maYeuCau} value={pr.maYeuCau}>
                        {formatPRCode(pr)} - {pr.tieuDe || 'Phiếu mua sắm'} ({formatCurrency(pr.tongTienDuKien)})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nhà cung cấp chào giá *
                  </label>
                  <select
                    disabled={!!editingQuote}
                    value={selectedSupplierId}
                    onChange={(e) => setSelectedSupplierId(e.target.value ? Number(e.target.value) : '')}
                    className="w-full h-10 px-3 bg-white border border-slate-200 rounded-lg text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-600/20 focus:border-indigo-600 disabled:bg-slate-50 truncate"
                  >
                    <option value="">Chọn nhà cung cấp</option>
                    {suppliers.map(s => (
                      <option key={s.maNhaCungCap} value={s.maNhaCungCap}>
                        {s.tenNhaCungCap} (MST: {s.maSoThue})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Product Price Input Table */}
              <div className="border border-slate-200 rounded-xl overflow-hidden mt-4">
                <div className="bg-slate-50/70 px-4 py-3 text-xs font-semibold text-slate-700 border-b border-slate-200 flex justify-between items-center">
                  <span>Chi tiết đơn giá chào từng mặt hàng</span>
                  <span className="tabular-nums text-slate-500 font-normal">{quoteItems.length} sản phẩm</span>
                </div>
                {quoteItems.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    Vui lòng chọn Phiếu yêu cầu mua sắm để nạp danh sách sản phẩm
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50/70 text-slate-500 border-b border-slate-200">
                        <tr>
                          <th className="py-2.5 px-3 font-medium">Sản phẩm</th>
                          <th className="py-2.5 px-3 text-right font-medium whitespace-nowrap">SL</th>
                          <th className="py-2.5 px-3 text-right font-medium whitespace-nowrap">Giá dự kiến</th>
                          <th className="py-2.5 px-3 text-right w-36 font-medium whitespace-nowrap">Đơn giá chào (đ) *</th>
                          <th className="py-2.5 px-3 text-right font-medium whitespace-nowrap">Thành tiền</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {quoteItems.map((item, idx) => {
                          const subtotal = item.soLuong * item.donGiaChao;
                          return (
                            <tr key={idx}>
                              <td className="py-2.5 px-3 font-medium text-slate-900">
                                <div>{item.sanPham.tenSanPham}</div>
                                <div className="text-xs text-slate-500 font-normal">
                                  ĐVT: {item.sanPham.donViTinh || 'Chiếc'}
                                </div>
                              </td>
                              <td className="py-2.5 px-3 text-right font-medium tabular-nums whitespace-nowrap">
                                {item.soLuong}
                              </td>
                              <td className="py-2.5 px-3 text-right text-slate-600 tabular-nums whitespace-nowrap">
                                {item.donGiaDuKien > 0 ? formatCurrency(item.donGiaDuKien) : '-'}
                              </td>
                              <td className="py-2.5 px-3 text-right">
                                <input
                                  type="number"
                                  min="1000"
                                  step="1000"
                                  aria-label={`Đơn giá chào cho ${item.sanPham.tenSanPham}`}
                                  value={item.donGiaChao || ''}
                                  onChange={(e) => {
                                    const val = Number(e.target.value) || 0;
                                    setQuoteItems(quoteItems.map((it, i) => i === idx ? { ...it, donGiaChao: val } : it));
                                  }}
                                  className="w-full px-2.5 py-1.5 text-right tabular-nums border border-slate-200 rounded-md text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600/20 focus:border-indigo-600"
                                />
                              </td>
                              <td className="py-2.5 px-3 text-right font-semibold text-indigo-600 tabular-nums whitespace-nowrap">
                                {formatCurrency(subtotal)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot className="bg-slate-50/70 font-semibold border-t border-slate-200">
                        <tr>
                          <td colSpan={4} className="py-2.5 px-3 text-right text-slate-700 whitespace-nowrap">Tổng cộng báo giá</td>
                          <td className="py-2.5 px-3 text-right font-semibold text-indigo-600 text-sm tabular-nums whitespace-nowrap">
                            {formatCurrency(calculateTotal)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-medium rounded-lg cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submitting || quoteItems.length === 0}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Đang lưu...' : (editingQuote ? 'Cập nhật' : 'Lưu báo giá')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirmQuote && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="bg-white w-full max-w-md rounded-xl border border-slate-200 shadow-[0_8px_24px_rgba(0,0,0,0.06)] overflow-hidden p-6 space-y-4">
            <div className="w-10 h-10 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center border border-rose-100">
              <AlertTriangle className="w-5 h-5" strokeWidth={1.5} />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900">Xác nhận xóa báo giá?</h3>
              <p className="text-sm text-slate-600 mt-1">
                Bạn có chắc chắn muốn xóa báo giá <strong className="tabular-nums">BG-{String(deleteConfirmQuote.maBaoGia).padStart(4, '0')}</strong> của nhà cung cấp {deleteConfirmQuote.nhaCungCap?.tenNhaCungCap}?
              </p>
            </div>
            <div className="pt-2 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeleteConfirmQuote(null)}
                className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-medium rounded-lg cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleDelete}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-sm font-medium rounded-lg cursor-pointer"
              >
                Xác nhận xóa
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
