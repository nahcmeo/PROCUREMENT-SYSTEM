import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { 
  Search, 
  RotateCcw, 
  Check, 
  CheckCircle2, 
  X, 
  XCircle, 
  Clock, 
  ShieldCheck, 
  AlertTriangle, 
  ArrowLeft, 
  ChevronLeft, 
  ChevronRight, 
  ChevronDown,
  ShoppingBag,
  Info,
  Calendar,
  User,
  Building,
  FileText,
  DollarSign
} from 'lucide-react';
import api from '../services/api';
import { YeuCauMuaSam, NguoiDung } from '../types';
import { StatusBadge } from '../components/StatusBadge';

interface ApprovalRequestsPageProps {
  onBreadcrumbChange?: (sub?: string, show?: boolean) => void;
}

export const ApprovalRequestsPage: React.FC<ApprovalRequestsPageProps> = ({ onBreadcrumbChange }) => {
  const { currentUser } = useAuth();

  // Chế độ hiển thị: 'list' (danh sách) | 'detail' (chi tiết & quyết định duyệt)
  const [viewMode, setViewMode] = useState<'list' | 'detail'>('list');

  // Dữ liệu chính
  const [requests, setRequests] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedPR, setSelectedPR] = useState<any | null>(null);

  // Bộ lọc & Tìm kiếm
  const [search, setSearch] = useState('');
  const [limitFilter, setLimitFilter] = useState<'all' | 'within' | 'over'>('all');
  const [dateFilter, setDateFilter] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Form phê duyệt / từ chối
  const [approvalNote, setApprovalNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    type: 'PHE_DUYET' | 'TU_CHOI';
  }>({
    isOpen: false,
    type: 'PHE_DUYET'
  });

  // Xử lý phê duyệt hàng loạt
  const [selectedPrIds, setSelectedPrIds] = useState<number[]>([]);
  const [batchModal, setBatchModal] = useState<{
    isOpen: boolean;
    type: 'PHE_DUYET' | 'TU_CHOI';
  }>({
    isOpen: false,
    type: 'PHE_DUYET'
  });
  const [batchNote, setBatchNote] = useState('');
  const [batchSubmitting, setBatchSubmitting] = useState(false);

  // Thông báo Toast / Banner
  const [banner, setBanner] = useState<{
    type: 'success' | 'error' | 'warning';
    title: string;
    desc?: string;
  } | null>(null);

  // Hạn mức của người dùng đăng nhập hiện tại
  const userRoleCode = currentUser?.vaiTros?.[0]?.maVaiTro || 'TRUONG_PHONG';
  const isDirector = userRoleCode === 'GIAM_DOC';
  const isAdmin = userRoleCode === 'ADMIN';
  const [approverLimit, setApproverLimit] = useState<number>(isDirector ? 1000000000 : 50000000);
  const [allLimits, setAllLimits] = useState<any[]>([]);
  const approverRoleTitle = isDirector ? 'NPD2 (Ban Giám Đốc)' : 'NPD1 (Trưởng phòng)';
  const limitLabel = isDirector 
    ? `Không giới hạn / Trên ${new Intl.NumberFormat('vi-VN').format(approverLimit)} ₫` 
    : `Tối đa ${new Intl.NumberFormat('vi-VN').format(approverLimit)} ₫`;

  // Tự động ẩn thông báo sau 4 giây
  useEffect(() => {
    if (!banner) return;
    const timer = setTimeout(() => {
      setBanner(null);
    }, 4000);
    return () => clearTimeout(timer);
  }, [banner]);

  // Cập nhật Breadcrumb với Header phía trên
  useEffect(() => {
    if (!onBreadcrumbChange) return;
    if (viewMode === 'detail') {
      onBreadcrumbChange('Chi tiết chờ duyệt', true);
    } else {
      onBreadcrumbChange(undefined, false);
    }
  }, [viewMode, onBreadcrumbChange]);

  // Helpers định dạng tiền tệ & mã phiếu
  const formatMoney = (val: number | string) => {
    const num = Number(val) || 0;
    return new Intl.NumberFormat('vi-VN').format(num) + ' ₫';
  };

  const formatNumberOnly = (val: number | string) => {
    const num = Number(val) || 0;
    return new Intl.NumberFormat('vi-VN').format(num);
  };

  const formatCode = (pr: any) => {
    if (!pr) return 'PR-0000';
    if (pr.maCode) return pr.maCode;
    const num = pr.maYeuCau || 1;
    const dateStr = pr.ngayTao ? pr.ngayTao.substring(0, 10).replace(/-/g, '') : '20261106';
    return `PR-${dateStr}-${String(num).padStart(3, '0')}`;
  };

  const formatDate = (isoString?: string) => {
    if (!isoString) return '--/--/----';
    try {
      const d = new Date(isoString);
      if (isNaN(d.getTime())) return isoString;
      const day = String(d.getDate()).padStart(2, '0');
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const year = d.getFullYear();
      return `${day}/${month}/${year}`;
    } catch {
      return isoString;
    }
  };

  // Tải danh sách yêu cầu chờ duyệt & hạn mức
  const loadData = async () => {
    setLoading(true);
    try {
      // 1. Tải hạn mức thực tế từ DB
      try {
        const hmRes = await api.get<any[]>('/han-muc');
        if (hmRes.data && Array.isArray(hmRes.data)) {
          setAllLimits(hmRes.data);
          if (isDirector) {
            const matched = hmRes.data.find(h => h.vaiTro?.maVaiTro === 'GIAM_DOC');
            if (matched && matched.soTienToiDa) {
              setApproverLimit(Number(matched.soTienToiDa));
            }
          } else {
            const myDept = (currentUser?.phongBan || '').trim().toLowerCase();
            const deptMatch = hmRes.data.find(
              h => h.vaiTro?.maVaiTro === 'TRUONG_PHONG' && (h.phongBan || '').trim().toLowerCase() === myDept && myDept !== ''
            );
            const defaultMatch = hmRes.data.find(
              h => h.vaiTro?.maVaiTro === 'TRUONG_PHONG' && !(h.phongBan || '').trim()
            );
            const matched = deptMatch || defaultMatch;
            if (matched && matched.soTienToiDa) {
              setApproverLimit(Number(matched.soTienToiDa));
            }
          }
        }
      } catch (e) {
        console.warn('Could not load dynamic limits, using fallback');
      }

      // 2. Tải yêu cầu mua sắm chờ duyệt
      const res = await api.get<any[]>('/yeu-cau-mua-sam');
      if (res.data && Array.isArray(res.data)) {
        // Lấy các phiếu chờ duyệt (cấp 1 hoặc cấp 2)
        const pending = res.data.filter(r => 
          r.trangThai === 'CHO_DUYET' || r.trangThai === 'CHO_DUYET_CAP_2'
        );
        setRequests(pending);
      } else {
        setRequests([]);
      }
    } catch {
      setRequests([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setApproverLimit(isDirector ? 1000000000 : 50000000);
    loadData();
  }, [currentUser?.maNguoiDung, userRoleCode]);

  const isSameDepartment = (pr: any) => {
    if (isDirector || isAdmin) return true;
    const myDept = (currentUser?.phongBan || '').trim().toLowerCase();
    const reqDept = (pr?.nguoiYeuCau?.phongBan || '').trim().toLowerCase();
    return Boolean(myDept && reqDept && myDept === reqDept);
  };

  const getDeptTpLimit = (dept?: string) => {
    const d = (dept || '').trim().toLowerCase();
    const deptMatch = allLimits.find(
      h => h.vaiTro?.maVaiTro === 'TRUONG_PHONG' && (h.phongBan || '').trim().toLowerCase() === d && d !== ''
    );
    const defaultMatch = allLimits.find(
      h => h.vaiTro?.maVaiTro === 'TRUONG_PHONG' && !(h.phongBan || '').trim()
    );
    return Number(deptMatch?.soTienToiDa ?? defaultMatch?.soTienToiDa ?? 50000000);
  };

  const canCurrentUserApproveItem = (pr: any) => {
    if (!isSameDepartment(pr)) return false;
    if (isDirector) {
      return pr.trangThai === 'CHO_DUYET_CAP_2';
    }
    if (isAdmin) return pr.trangThai === 'CHO_DUYET' || pr.trangThai === 'CHO_DUYET_CAP_2';
    return pr.trangThai === 'CHO_DUYET';
  };

  // Tính toán 3 thẻ KPI theo đúng chuẩn Figma
  const stats = useMemo(() => {
    const pendingList = requests.filter(canCurrentUserApproveItem);
    const pendingCount = pendingList.length;
    const pendingAmount = pendingList.reduce((acc, r) => acc + (Number(r.tongTienDuKien) || 0), 0);
    
    // Trong hạn mức vs Vượt hạn mức
    const withinLimitList = pendingList.filter(r => (Number(r.tongTienDuKien) || 0) <= approverLimit);
    const withinLimitCount = withinLimitList.length;
    const overLimitCount = pendingCount - withinLimitCount;

    return {
      pendingCount,
      pendingAmount,
      withinLimitCount,
      overLimitCount
    };
  }, [requests, approverLimit, isDirector, isAdmin, currentUser?.phongBan, allLimits]);

  // Bộ lọc danh sách
  const filteredRequests = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests.filter(item => {
      // Chỉ xem phiếu đang chờ duyệt phù hợp cấp thẩm quyền & phòng ban
      if (!canCurrentUserApproveItem(item)) return false;

      const codeStr = formatCode(item).toLowerCase();
      const titleStr = (item.tieuDe || '').toLowerCase();
      const userStr = (item.nguoiYeuCau?.hoVaTen || '').toLowerCase();
      const userCodeStr = `nv00${item.nguoiYeuCau?.maNguoiDung || ''}`.toLowerCase();

      const matchSearch = !q || codeStr.includes(q) || titleStr.includes(q) || userStr.includes(q) || userCodeStr.includes(q);

      let matchLimit = true;
      const amount = Number(item.tongTienDuKien) || 0;
      if (limitFilter === 'within') matchLimit = amount <= approverLimit;
      else if (limitFilter === 'over') matchLimit = amount > approverLimit;

      return matchSearch && matchLimit;
    });
  }, [requests, search, limitFilter, approverLimit, isDirector, isAdmin, currentUser?.phongBan, allLimits]);

  // Phân trang
  useEffect(() => {
    setCurrentPage(1);
  }, [search, limitFilter, dateFilter, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredRequests.length / pageSize));
  const startIndex = (currentPage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, filteredRequests.length);
  const paginatedRequests = useMemo(() => {
    return filteredRequests.slice(startIndex, endIndex);
  }, [filteredRequests, startIndex, endIndex]);

  const selectedPRs = useMemo(() => {
    return requests.filter(r => selectedPrIds.includes(r.maYeuCau));
  }, [requests, selectedPrIds]);

  const selectedTotalAmount = useMemo(() => {
    return selectedPRs.reduce((sum, r) => sum + (Number(r.tongTienDuKien) || 0), 0);
  }, [selectedPRs]);

  const handleToggleSelect = (prId: number) => {
    setSelectedPrIds(prev =>
      prev.includes(prId) ? prev.filter(id => id !== prId) : [...prev, prId]
    );
  };

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      const pageIds = paginatedRequests.map(r => r.maYeuCau);
      setSelectedPrIds(prev => Array.from(new Set([...prev, ...pageIds])));
    } else {
      const pageIds = new Set(paginatedRequests.map(r => r.maYeuCau));
      setSelectedPrIds(prev => prev.filter(id => !pageIds.has(id)));
    }
  };

  const isAllPageSelected = paginatedRequests.length > 0 && paginatedRequests.every(r => selectedPrIds.includes(r.maYeuCau));
  const isPartiallySelected = paginatedRequests.some(r => selectedPrIds.includes(r.maYeuCau)) && !isAllPageSelected;

  const handleBatchConfirmAction = async () => {
    if (selectedPrIds.length === 0) return;
    const { type } = batchModal;
    setBatchSubmitting(true);

    try {
      const results = await Promise.allSettled(
        selectedPrIds.map(prId => 
          api.post(`/yeu-cau-mua-sam/${prId}/phe-duyet`, {
            maNguoiDung: currentUser?.maNguoiDung || 3,
            quyetDinh: type,
            yKien: batchNote.trim() || (type === 'PHE_DUYET' ? 'Phê duyệt hàng loạt' : 'Từ chối hàng loạt')
          })
        )
      );

      const successful = results.filter(r => r.status === 'fulfilled').length;
      const failed = results.filter(r => r.status === 'rejected').length;

      if (failed === 0) {
        setBanner({
          type: type === 'PHE_DUYET' ? 'success' : 'warning',
          title: type === 'PHE_DUYET' ? `Phê duyệt thành công ${successful} yêu cầu` : `Đã từ chối ${successful} yêu cầu`,
          desc: `Tất cả các phiếu đã chọn được cập nhật trạng thái đồng loạt.`
        });
      } else {
        setBanner({
          type: 'warning',
          title: `Xử lý xong ${successful}/${selectedPrIds.length} yêu cầu`,
          desc: `${failed} yêu cầu xử lý không thành công do không đúng trạng thái hoặc vượt hạn mức.`
        });
      }

      setBatchModal({ isOpen: false, type: 'PHE_DUYET' });
      setSelectedPrIds([]);
      setBatchNote('');
      loadData();
    } catch (err: any) {
      setBanner({
        type: 'error',
        title: 'Lỗi khi xử lý hàng loạt',
        desc: err.message || 'Đã có lỗi xảy ra.'
      });
    } finally {
      setBatchSubmitting(false);
    }
  };

  // Mở màn hình xem chi tiết và phê duyệt
  const handleOpenDetail = async (pr: any) => {
    setSelectedPR(pr);
    setApprovalNote('');
    setViewMode('detail');

    // Tải chi tiết sản phẩm nếu chưa có
    if (!pr.chiTietList || pr.chiTietList.length === 0) {
      try {
        const res = await api.get(`/yeu-cau-mua-sam/${pr.maYeuCau}`);
        if (res.data) {
          setSelectedPR(res.data);
        }
      } catch (err) {
        console.log('Không thể tải chi tiết, dùng thông tin hiện tại');
      }
    }
  };

  // Xác nhận thực hiện phê duyệt / từ chối
  const handleConfirmDecision = async () => {
    if (!selectedPR) return;
    const { type } = confirmModal;
    setSubmitting(true);

    try {
      // Gọi API backend
      const res = await api.post(`/yeu-cau-mua-sam/${selectedPR.maYeuCau}/phe-duyet`, {
        maNguoiDung: currentUser?.maNguoiDung || 3,
        quyetDinh: type,
        yKien: approvalNote
      });

      const nextStatus = res.data?.trangThai;
      if (type === 'PHE_DUYET' && nextStatus === 'CHO_DUYET_CAP_2') {
        setBanner({
          type: 'warning',
          title: 'Đã duyệt cấp 1 và chuyển Ban Giám Đốc',
          desc: `Phiếu ${formatCode(selectedPR)} vượt hạn mức (${formatMoney(approverLimit)}) nên đã được chuyển lên Ban Giám Đốc phê duyệt.`
        });
      } else {
        setBanner({
          type: type === 'PHE_DUYET' ? 'success' : 'warning',
          title: type === 'PHE_DUYET' ? 'Đã phê duyệt yêu cầu thành công' : 'Đã từ chối yêu cầu',
          desc: `Phiếu ${formatCode(selectedPR)} đã được cập nhật trạng thái.`
        });
      }

      // Cập nhật lại state danh sách
      setRequests(prev => prev.filter(r => r.maYeuCau !== selectedPR.maYeuCau));
      setConfirmModal({ isOpen: false, type: 'PHE_DUYET' });
      setViewMode('list');
      setSelectedPR(null);
    } catch (err: any) {
      const errMsg = err.response?.data?.message || (typeof err.response?.data === 'string' ? err.response.data : '') || err.message || 'Thao tác không thành công';
      setBanner({
        type: 'error',
        title: 'Lỗi thực hiện phê duyệt',
        desc: errMsg
      });
      setConfirmModal({ isOpen: false, type: 'PHE_DUYET' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">

      {/* TOAST NOTIFICATION BANNER */}
      {banner && (
        <div
          role="status"
          aria-live="polite"
          className={`p-4 rounded-lg border flex items-start gap-3 shadow-md animate-operate-toast ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : banner.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          {banner.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          ) : banner.type === 'error' ? (
            <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          )}
          <div className="flex-1 text-sm">
            <p className="font-semibold">{banner.title}</p>
            {banner.desc && <p className="text-xs opacity-90 mt-0.5">{banner.desc}</p>}
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            aria-label="Đóng thông báo"
            className="text-slate-500 hover:text-slate-700 p-1 rounded-lg cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 1. MÀN HÌNH DANH SÁCH CHỜ DUYỆT (viewMode === 'list')                      */}
      {/* ========================================================================= */}
      {viewMode === 'list' && (
        <div className="space-y-6 animate-operate-view">

          {/* HEADER */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold text-slate-900 tracking-tight text-balance">
                Danh sách chờ duyệt
              </h1>
              <p className="text-sm text-slate-600 mt-1 text-pretty">
                Xem xét và quyết định các yêu cầu mua sắm
              </p>
            </div>
          </div>

          {/* TÓM TẮT DANH SÁCH: DẢI 3 KPI LIỀN MẠCH */}
          <div className="bg-white rounded-lg border border-slate-200 shadow-2xs grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
            {/* KPI 1: YÊU CẦU CHỜ DUYỆT */}
            <div className="p-4 sm:p-5">
              <span className="text-sm font-medium text-slate-600">Yêu cầu chờ duyệt</span>
              <div className="text-2xl font-semibold text-slate-900 mt-2 tabular-nums">
                {stats.pendingCount}
              </div>
              <span className="text-xs font-medium text-amber-700 mt-1.5 block">
                Cần xem xét
              </span>
            </div>

            {/* KPI 2: TỔNG TIỀN DỰ KIẾN */}
            <div className="p-4 sm:p-5">
              <span className="text-sm font-medium text-slate-600">Tổng tiền dự kiến</span>
              <div className="text-xl sm:text-2xl font-semibold text-[#4F46E5] mt-2 tabular-nums whitespace-nowrap">
                {formatMoney(stats.pendingAmount)}
              </div>
              <span className="text-xs font-medium text-slate-500 mt-1.5 block tabular-nums">
                {stats.pendingCount} yêu cầu chờ duyệt
              </span>
            </div>

            {/* KPI 3: TRONG HẠN MỨC CỦA BẠN */}
            <div className="p-4 sm:p-5">
              <span className="text-sm font-medium text-slate-600">Trong hạn mức của bạn</span>
              <div className="text-2xl font-semibold text-[#15803D] mt-2 tabular-nums">
                {stats.withinLimitCount}
              </div>
              <span className={`text-xs font-medium mt-1.5 block tabular-nums ${
                stats.overLimitCount > 0 ? 'text-amber-700' : 'text-slate-500'
              }`}>
                {stats.overLimitCount > 0 
                  ? `${stats.overLimitCount} yêu cầu vượt hạn mức` 
                  : 'Tất cả trong hạn mức'}
              </span>
            </div>
          </div>

          {/* CARD BẢNG DANH SÁCH CHỜ DUYỆT */}
          <div className="bg-white rounded-lg border border-slate-200 shadow-2xs overflow-hidden">
            
            {/* Header Bảng: Title & Pill badge */}
            <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex flex-wrap items-center gap-2.5 sm:gap-3">
              <h2 className="font-semibold text-base text-slate-900">
                Yêu cầu chờ duyệt
              </h2>
            </div>

            {/* Thanh Tìm Kiếm & Bộ Lọc */}
            <div className="p-4 sm:p-5 bg-slate-50/50 border-b border-slate-200 flex flex-wrap items-end gap-3 sm:gap-4">
              
              {/* Tìm kiếm */}
              <div className="w-full sm:flex-1 sm:min-w-[240px]">
                <label className="block text-sm font-medium text-slate-900 mb-1.5">
                  Tìm kiếm
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-500 absolute left-3 top-3 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Mã phiếu, nội dung, người đề nghị"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="w-full pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-lg text-sm placeholder-slate-500 text-slate-900 focus:outline-none focus:ring-1 focus:ring-[#4F46E5] focus:border-[#4F46E5] h-10"
                  />
                </div>
              </div>

              {/* Lọc Hạn Mức */}
              <div className="w-full sm:w-52">
                <label className="block text-sm font-medium text-slate-900 mb-1.5">
                  Hạn mức duyệt
                </label>
                <select
                  value={limitFilter}
                  onChange={(e) => setLimitFilter(e.target.value as any)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm font-medium text-slate-700 focus:outline-none focus:ring-1 focus:ring-[#4F46E5] h-10 cursor-pointer"
                >
                  <option value="all">Tất cả hạn mức</option>
                  <option value="within">Trong hạn mức của bạn</option>
                  <option value="over">Vượt hạn mức</option>
                </select>
              </div>

              {/* Lọc Ngày Tạo */}
              <div className="w-full sm:w-44">
                <label className="block text-sm font-medium text-slate-900 mb-1.5">
                  Ngày tạo
                </label>
                <select
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm font-medium text-slate-700 focus:outline-none focus:ring-1 focus:ring-[#4F46E5] h-10 cursor-pointer"
                >
                  <option value="all">Tất cả thời gian</option>
                  <option value="7days">7 ngày qua</option>
                  <option value="30days">30 ngày qua</option>
                </select>
              </div>

              {/* Nút Làm Mới */}
              <button
                type="button"
                onClick={loadData}
                className="w-full sm:w-auto justify-center h-10 px-4 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4 text-slate-500" />
                <span>Làm mới</span>
              </button>
            </div>

            {/* BẢNG DỮ LIỆU */}
            {loading ? (
              <div className="p-8 space-y-4">
                <div className="h-4 bg-slate-100 rounded w-full" />
                <div className="h-4 bg-slate-100 rounded w-5/6" />
                <div className="h-4 bg-slate-100 rounded w-4/6" />
                <div className="flex items-center justify-center gap-2 pt-4 text-slate-500 text-sm">
                  <RotateCcw className="w-4 h-4 animate-spin text-[#4F46E5]" />
                  <span>Đang tải danh sách chờ duyệt</span>
                </div>
              </div>
            ) : filteredRequests.length === 0 ? (
              <div className="py-16 px-6 text-center flex flex-col items-center justify-center">
                <div className="w-14 h-14 bg-emerald-50 rounded-2xl flex items-center justify-center mb-4 text-[#15803D]">
                  <CheckCircle2 className="w-7 h-7" />
                </div>
                <h3 className="text-base font-semibold text-slate-900">
                  Không có yêu cầu nào chờ phê duyệt
                </h3>
                <p className="text-sm text-slate-500 mt-1 max-w-sm">
                  Tất cả các phiếu mua sắm trong phạm vi của bạn đã được xử lý xong
                </p>
                {search && (
                  <button
                    type="button"
                    onClick={() => { setSearch(''); setLimitFilter('all'); }}
                    className="mt-4 px-4 py-2 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 cursor-pointer"
                  >
                    Xóa điều kiện tìm kiếm
                  </button>
                )}
              </div>
            ) : (
              <>
                {/* Mobile Card List (< md) */}
                <div className="md:hidden divide-y divide-slate-200">
                  {paginatedRequests.map((item) => {
                    const codeStr = formatCode(item);
                    const isOverLimit = (Number(item.tongTienDuKien) || 0) > approverLimit;
                    const isSelected = selectedPrIds.includes(item.maYeuCau);

                    return (
                      <div key={item.maYeuCau} className={`p-4 space-y-2.5 ${isSelected ? 'bg-indigo-50/40' : ''}`}>
                        <div className="flex items-start gap-2.5">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => handleToggleSelect(item.maYeuCau)}
                            aria-label={`Chọn ${codeStr}`}
                            className="w-4 h-4 mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer shrink-0"
                          />
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleOpenDetail(item)}
                                className="font-medium text-[#4F46E5] hover:underline text-sm whitespace-nowrap cursor-pointer text-left"
                              >
                                {codeStr}
                              </button>
                              <StatusBadge
                                status={item.trangThai}
                                labelOverride="Chờ duyệt"
                                className="shrink-0"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => handleOpenDetail(item)}
                              className="text-left block w-full cursor-pointer"
                            >
                              <span className="text-slate-700 text-xs block font-normal break-words">
                                {item.tieuDe || 'Chưa có tiêu đề'}
                              </span>
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-xs text-slate-600 pl-6">
                          <span>
                            {item.nguoiYeuCau?.hoVaTen || 'Phùng Bảo Trường'} · <span className="tabular-nums text-slate-500">NV0{item.nguoiYeuCau?.maNguoiDung ? String(item.nguoiYeuCau.maNguoiDung).padStart(2, '0') : '01'}</span>
                          </span>
                          <div className="text-right shrink-0">
                            <span className="font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                              {formatMoney(item.tongTienDuKien)}
                            </span>
                            {isOverLimit && (
                              <span className="text-xs text-amber-700 block font-medium">
                                Vượt hạn mức
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pl-6 pt-2 border-t border-slate-100">
                          <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
                            {formatDate(item.ngayTao)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleOpenDetail(item)}
                            className="text-xs font-medium text-[#4F46E5] hover:underline cursor-pointer whitespace-nowrap"
                          >
                            Xem chi tiết
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table (>= md) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-[#F1F5F9] text-xs font-semibold text-slate-600">
                        <th className="py-3 px-4 w-12 text-center">
                          <input
                            type="checkbox"
                            checked={isAllPageSelected}
                            ref={input => {
                              if (input) input.indeterminate = isPartiallySelected;
                            }}
                            onChange={handleSelectAll}
                            aria-label="Chọn tất cả trên trang này"
                            className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                            title="Chọn tất cả trên trang này"
                          />
                        </th>
                        <th className="py-3 px-6">Mã phiếu / Nội dung</th>
                        <th className="py-3 px-6 w-52">Người đề nghị</th>
                        <th className="py-3 px-6 text-right w-44 whitespace-nowrap">Tổng dự kiến (₫)</th>
                        <th className="py-3 px-6 w-44 whitespace-nowrap">Trạng thái</th>
                        <th className="py-3 px-6 w-32 whitespace-nowrap">Ngày tạo</th>
                        <th className="py-3 px-6 w-32 text-right whitespace-nowrap">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-sm">
                      {paginatedRequests.map((item) => {
                        const codeStr = formatCode(item);
                        const isOverLimit = (Number(item.tongTienDuKien) || 0) > approverLimit;
                        const isSelected = selectedPrIds.includes(item.maYeuCau);

                        return (
                          <tr 
                            key={item.maYeuCau} 
                            className={`hover:bg-slate-50/80 transition-colors group ${isSelected ? 'bg-indigo-50/70' : ''}`}
                          >
                            {/* Checkbox chọn hàng */}
                            <td className="py-4 px-4 text-center align-middle" onClick={(e) => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => handleToggleSelect(item.maYeuCau)}
                                aria-label={`Chọn ${codeStr}`}
                                className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                              />
                            </td>

                            {/* Mã phiếu / Nội dung */}
                            <td className="py-4 px-6 align-middle">
                              <button
                                type="button"
                                onClick={() => handleOpenDetail(item)}
                                className="text-left block group/link cursor-pointer"
                                title={`Xem chi tiết ${codeStr}`}
                              >
                                <span className="font-semibold text-[#4F46E5] group-hover/link:underline block text-sm whitespace-nowrap tabular-nums">
                                  {codeStr}
                                </span>
                                <span className="text-slate-600 text-xs block mt-1 line-clamp-1 max-w-md font-normal group-hover/link:text-slate-900">
                                  {item.tieuDe || 'Chưa có tiêu đề'}
                                </span>
                              </button>
                            </td>

                            {/* Người đề nghị */}
                            <td className="py-4 px-6 align-middle">
                              <span className="font-medium text-slate-900 block text-sm">
                                {item.nguoiYeuCau?.hoVaTen || 'Phùng Bảo Trường'}
                              </span>
                              <span className="text-xs text-slate-500 font-medium block mt-0.5 tabular-nums">
                                NV0{item.nguoiYeuCau?.maNguoiDung ? String(item.nguoiYeuCau.maNguoiDung).padStart(2, '0') : '01'}
                              </span>
                            </td>

                            {/* Tổng dự kiến (₫) */}
                            <td className="py-4 px-6 align-middle text-right">
                              <span className="font-semibold text-slate-900 text-sm tabular-nums whitespace-nowrap">
                                {formatNumberOnly(item.tongTienDuKien)}
                              </span>
                              {isOverLimit && (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200/70 text-xs mt-1 font-medium whitespace-nowrap">
                                  Vượt hạn mức
                                </span>
                              )}
                            </td>

                            {/* Trạng thái NPD1 / NPD2 */}
                            <td className="py-4 px-6 align-middle">
                              <StatusBadge 
                                status={item.trangThai} 
                                labelOverride="Chờ duyệt" 
                              />
                            </td>

                            {/* Ngày tạo */}
                            <td className="py-4 px-6 align-middle">
                              <span className="text-xs text-slate-600 tabular-nums block whitespace-nowrap">
                                {formatDate(item.ngayTao)}
                              </span>
                            </td>

                            {/* Thao tác */}
                            <td className="py-4 px-6 align-middle text-right">
                              <button
                                type="button"
                                onClick={() => handleOpenDetail(item)}
                                className="text-xs font-medium text-[#4F46E5] hover:text-[#4338CA] hover:bg-indigo-50 px-2.5 py-1.5 rounded-lg cursor-pointer inline-flex items-center whitespace-nowrap transition-colors"
                              >
                                <span>Xem chi tiết</span>
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {/* Phân Trang Chuẩn */}
            {filteredRequests.length > 0 && (
              <div className="px-4 sm:px-6 py-4 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 font-medium">
                <div className="tabular-nums">
                  Hiển thị {startIndex + 1}–{endIndex} trong {filteredRequests.length} yêu cầu
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3">
                  <div className="flex items-center gap-2">
                    <span className="whitespace-nowrap">Số dòng:</span>
                    <select
                      value={pageSize}
                      aria-label="Số dòng trên mỗi trang"
                      onChange={(e) => setPageSize(Number(e.target.value))}
                      className="border border-slate-200 rounded-lg px-2 py-1 bg-white text-xs text-slate-700 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <option value={5}>5 / trang</option>
                      <option value={10}>10 / trang</option>
                      <option value={20}>20 / trang</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={currentPage <= 1}
                      onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                      className={`h-8 px-3 rounded-lg border text-xs font-medium transition whitespace-nowrap ${
                        currentPage <= 1
                          ? 'border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed'
                          : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer'
                      }`}
                    >
                      Trước
                    </button>

                    {(() => {
                      const pages: (number | 'ellipsis')[] = [];
                      if (totalPages <= 7) {
                        for (let i = 1; i <= totalPages; i++) pages.push(i);
                      } else {
                        pages.push(1);
                        if (currentPage > 3) pages.push('ellipsis');
                        for (let i = Math.max(2, currentPage - 1); i <= Math.min(totalPages - 1, currentPage + 1); i++) {
                          pages.push(i);
                        }
                        if (currentPage < totalPages - 2) pages.push('ellipsis');
                        pages.push(totalPages);
                      }
                      return pages.map((pNum, idx) =>
                        pNum === 'ellipsis' ? (
                          <span key={`e-${idx}`} className="px-1.5 text-slate-500 select-none">…</span>
                        ) : (
                          <button
                            key={pNum}
                            type="button"
                            onClick={() => setCurrentPage(pNum)}
                            aria-current={pNum === currentPage ? 'page' : undefined}
                            aria-label={`Trang ${pNum}`}
                            className={`w-8 h-8 rounded-lg text-xs font-medium transition cursor-pointer tabular-nums ${
                              pNum === currentPage
                                ? 'bg-[#4F46E5] text-white shadow-2xs'
                                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {pNum}
                          </button>
                        )
                      );
                    })()}

                    <button
                      type="button"
                      disabled={currentPage >= totalPages}
                      onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                      className={`h-8 px-3 rounded-lg border text-xs font-medium transition whitespace-nowrap ${
                        currentPage >= totalPages
                          ? 'border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed'
                          : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer'
                      }`}
                    >
                      Sau
                    </button>
                  </div>
                </div>
              </div>
            )}

          </div>

        </div>
      )}

      {/* THANH TÁC VỤ NỔI CHO DUYỆT HÀNG LOẠT (FLOATING ACTION BAR) */}
      {viewMode === 'list' && selectedPrIds.length > 0 && (
        <div className="fixed bottom-4 sm:bottom-6 inset-x-4 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 z-40 max-w-3xl pointer-events-none">
          <div className="pointer-events-auto animate-operate-dock bg-slate-900/95 backdrop-blur-md text-white px-4 sm:px-6 py-3.5 rounded-xl shadow-2xl border border-slate-700/80 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 sm:gap-6">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-indigo-500/20 text-indigo-300 flex items-center justify-center font-bold text-xs border border-indigo-500/30 shrink-0 tabular-nums">
                {selectedPrIds.length}
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-white tracking-[0.01em]">
                  Đã chọn {selectedPrIds.length} phiếu yêu cầu
                </div>
                <div className="text-xs text-slate-300 font-medium tracking-[0.01em] mt-0.5">
                  Tổng dự kiến: <span className="font-semibold text-emerald-400 tabular-nums">{formatMoney(selectedTotalAmount)}</span>
                </div>
              </div>
            </div>

            <div className="hidden sm:block h-8 w-px bg-slate-700" />

            <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-2.5">
              <button
                type="button"
                onClick={() => setSelectedPrIds([])}
                className="px-3 py-1.5 text-xs font-medium tracking-[0.01em] text-slate-300 hover:text-white transition cursor-pointer whitespace-nowrap"
              >
                Bỏ chọn
              </button>

              <button
                type="button"
                onClick={() => {
                  setBatchModal({ isOpen: true, type: 'TU_CHOI' });
                  setBatchNote('');
                }}
                className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 active:scale-[0.98] text-white text-xs font-medium rounded-lg transition inline-flex items-center gap-1.5 cursor-pointer shadow-xs whitespace-nowrap"
              >
                <XCircle className="w-3.5 h-3.5 shrink-0" />
                <span>Từ chối ({selectedPrIds.length})</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setBatchModal({ isOpen: true, type: 'PHE_DUYET' });
                  setBatchNote('');
                }}
                className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 active:scale-[0.98] text-white text-xs font-semibold rounded-lg transition inline-flex items-center gap-1.5 cursor-pointer shadow-md whitespace-nowrap"
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Phê duyệt hàng loạt ({selectedPrIds.length})</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 2. MÀN HÌNH CHI TIẾT & QUYẾT ĐỊNH DUYỆT (viewMode === 'detail')           */}
      {/* ========================================================================= */}
      {viewMode === 'detail' && selectedPR && (
        <div className="space-y-6 animate-operate-view">

          {/* THANH ĐIỀU HƯỚNG QUAY LẠI */}
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => { setViewMode('list'); setSelectedPR(null); }}
              className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Quay lại danh sách chờ duyệt</span>
            </button>
          </div>

          {/* HEADER CHI TIẾT PHIẾU */}
          <div className="bg-white p-5 sm:p-6 rounded-lg border border-slate-200 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-xs font-semibold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-md whitespace-nowrap tabular-nums">
                  {formatCode(selectedPR)}
                </span>
                <span className="text-xs font-medium text-amber-800 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200/70 whitespace-nowrap">
                  Chờ duyệt
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 mt-2 tracking-tight text-balance">
                {selectedPR.tieuDe || 'Chưa có tiêu đề'}
              </h1>
              <p className="text-xs text-slate-600 mt-1 tabular-nums">
                Ngày tạo: {formatDate(selectedPR.ngayTao)} · Người lập: {selectedPR.nguoiYeuCau?.hoVaTen || 'Phùng Bảo Trường'}
              </p>
            </div>

            <div className="text-left md:text-right shrink-0 bg-slate-50 border border-slate-200 rounded-lg px-4 py-2.5">
              <span className="text-xs font-medium text-slate-600">Tổng ngân sách dự kiến</span>
              <div className="text-xl sm:text-2xl font-semibold text-[#4F46E5] mt-0.5 tabular-nums whitespace-nowrap">
                {formatMoney(selectedPR.tongTienDuKien)}
              </div>
            </div>
          </div>

          {/* CẢNH BÁO HẠN MỨC */}
          {(Number(selectedPR.tongTienDuKien) || 0) > approverLimit ? (
            <div className="bg-white border border-slate-200 border-l-4 border-l-amber-500 rounded-lg p-4 flex items-start gap-3 shadow-2xs">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-sm text-slate-900 flex-1">
                <p className="font-semibold text-balance">Phiếu vượt hạn mức phê duyệt của bạn ({formatMoney(approverLimit)})</p>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  {!isDirector && !isAdmin
                    ? `Tổng dự kiến là ${formatMoney(selectedPR.tongTienDuKien)}. Bạn chỉ có quyền duyệt cấp 1 và chuyển lên Ban Giám Đốc phê duyệt quyết định cuối cùng.`
                    : `Tổng dự kiến là ${formatMoney(selectedPR.tongTienDuKien)}. Bạn không thể phê duyệt phiếu vượt quá hạn mức cho phép.`}
                </p>
              </div>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 border-l-4 border-l-[#15803D] rounded-lg p-4 flex items-start gap-3 shadow-2xs">
              <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
              <div className="text-sm text-slate-900 flex-1">
                <p className="font-semibold text-balance">Phiếu nằm trong hạn mức phê duyệt ({formatMoney(approverLimit)})</p>
              </div>
            </div>
          )}

          {/* BẢNG DANH MỤC HÀNG HÓA / THIẾT BỊ CHI TIẾT */}
          <div className="bg-white rounded-lg border border-slate-200 shadow-2xs overflow-hidden">
            <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
              <h3 className="font-semibold text-sm text-slate-900">
                Danh sách sản phẩm / vật tư đề nghị mua sắm
              </h3>
              <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
                {selectedPR.chiTietList?.length || 0} dòng
              </span>
            </div>

            {/* Mobile Item Cards (< md) */}
            <div className="md:hidden divide-y divide-slate-200">
              {(selectedPR.chiTietList && selectedPR.chiTietList.length > 0) ? (
                <>
                  {selectedPR.chiTietList.map((it: any, idx: number) => {
                    const totalItem = (Number(it.soLuong) || 0) * (Number(it.donGiaDuKien) || 0);
                    return (
                      <div key={it.maChiTietYeuCau || idx} className="p-4 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-sm font-medium text-slate-900">
                            {idx + 1}. {it.sanPham?.tenSanPham || it.tenSanPham || 'Vật tư mua sắm'}
                          </span>
                          <span className="text-sm font-semibold text-slate-900 tabular-nums whitespace-nowrap shrink-0">
                            {formatNumberOnly(totalItem)} ₫
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 tabular-nums">
                          {it.soLuong} {it.sanPham?.donViTinh || it.donViTinh || 'Chiếc'} × {formatNumberOnly(it.donGiaDuKien)} ₫
                        </div>
                      </div>
                    );
                  })}
                  <div className="px-4 py-3 bg-slate-50/80 flex items-center justify-between border-t border-slate-200">
                    <span className="text-xs font-semibold text-slate-700">Tổng cộng dự kiến</span>
                    <span className="text-base font-semibold text-[#4F46E5] tabular-nums whitespace-nowrap">
                      {formatMoney(selectedPR.tongTienDuKien)}
                    </span>
                  </div>
                </>
              ) : (
                <div className="py-6 text-center text-slate-500 text-xs">
                  Không có dữ liệu dòng sản phẩm
                </div>
              )}
            </div>
            
            {/* Desktop Item Table (>= md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/75 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-6 w-12 text-center whitespace-nowrap">STT</th>
                    <th className="py-3 px-6">Tên sản phẩm / Quy cách</th>
                    <th className="py-3 px-6 w-32 text-center whitespace-nowrap">Đơn vị tính</th>
                    <th className="py-3 px-6 w-28 text-right whitespace-nowrap">Số lượng</th>
                    <th className="py-3 px-6 w-44 text-right whitespace-nowrap">Đơn giá dự kiến</th>
                    <th className="py-3 px-6 w-48 text-right whitespace-nowrap">Thành tiền (₫)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {(selectedPR.chiTietList && selectedPR.chiTietList.length > 0) ? (
                    selectedPR.chiTietList.map((it: any, idx: number) => {
                      const totalItem = (Number(it.soLuong) || 0) * (Number(it.donGiaDuKien) || 0);
                      return (
                        <tr key={it.maChiTietYeuCau || idx} className="hover:bg-slate-50/60">
                          <td className="py-3.5 px-6 text-center text-slate-500 text-xs tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="py-3.5 px-6 font-medium text-slate-900">
                            {it.sanPham?.tenSanPham || it.tenSanPham || 'Vật tư mua sắm'}
                          </td>
                          <td className="py-3.5 px-6 text-center text-slate-600 text-xs whitespace-nowrap">
                            {it.sanPham?.donViTinh || it.donViTinh || 'Chiếc'}
                          </td>
                          <td className="py-3.5 px-6 text-right font-medium text-slate-900 tabular-nums">
                            {it.soLuong}
                          </td>
                          <td className="py-3.5 px-6 text-right text-slate-600 text-xs tabular-nums whitespace-nowrap">
                            {formatNumberOnly(it.donGiaDuKien)} ₫
                          </td>
                          <td className="py-3.5 px-6 text-right font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                            {formatNumberOnly(totalItem)} ₫
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-500 text-xs">
                        Không có dữ liệu dòng sản phẩm
                      </td>
                    </tr>
                  )}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-50/80 font-semibold text-slate-900 border-t border-slate-200">
                    <td colSpan={5} className="py-3 px-6 text-right text-xs">
                      Tổng cộng dự kiến
                    </td>
                    <td className="py-3 px-6 text-right text-base text-[#4F46E5] tabular-nums whitespace-nowrap">
                      {formatMoney(selectedPR.tongTienDuKien)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* KHỐI QUYẾT ĐỊNH PHÊ DUYỆT (DECISION BOX) */}
          <div className="bg-white rounded-lg border border-slate-200 shadow-2xs p-5 sm:p-6 space-y-4">
            <h3 className="text-base font-semibold text-slate-900">
              Quyết định phê duyệt
            </h3>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-2">
                Ý kiến phê duyệt / Lý do từ chối
              </label>
              <textarea
                rows={3}
                value={approvalNote}
                onChange={(e) => setApprovalNote(e.target.value)}
                placeholder="Nhập ghi chú phê duyệt hoặc từ chối"
                className="w-full p-3 bg-white border border-slate-200 rounded-lg text-sm placeholder-slate-500 text-slate-900 focus:outline-none focus:ring-1 focus:ring-[#4F46E5] focus:border-[#4F46E5]"
              />
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmModal({ isOpen: true, type: 'TU_CHOI' })}
                className="w-full sm:w-auto justify-center h-10 px-5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-medium text-sm inline-flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
              >
                <XCircle className="w-4 h-4 shrink-0" />
                <span>Từ chối duyệt</span>
              </button>

              <button
                type="button"
                disabled={isDirector && (Number(selectedPR.tongTienDuKien) || 0) > approverLimit}
                onClick={() => setConfirmModal({ isOpen: true, type: 'PHE_DUYET' })}
                title={
                  isDirector && (Number(selectedPR.tongTienDuKien) || 0) > approverLimit
                    ? 'Phiếu vượt hạn mức phê duyệt của bạn'
                    : !isDirector && !isAdmin && (Number(selectedPR.tongTienDuKien) || 0) > approverLimit
                    ? 'Duyệt cấp 1 và chuyển lên Ban Giám Đốc phê duyệt'
                    : undefined
                }
                className="w-full sm:w-auto justify-center h-10 px-6 rounded-lg bg-[#15803D] hover:bg-[#166534] active:bg-[#14532D] disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-white font-medium text-sm inline-flex items-center gap-2 cursor-pointer transition-colors shadow-sm whitespace-nowrap"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  {!isDirector && !isAdmin && (Number(selectedPR.tongTienDuKien) || 0) > approverLimit
                    ? 'Duyệt & Chuyển Giám đốc'
                    : 'Phê duyệt yêu cầu'}
                </span>
              </button>
            </div>
          </div>

        </div>
      )}

      {/* MODAL XÁC NHẬN PHÊ DUYỆT / TỪ CHỐI */}
      {confirmModal.isOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl border border-slate-200 space-y-4 animate-operate-modal">
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                confirmModal.type === 'PHE_DUYET' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
              }`}>
                {confirmModal.type === 'PHE_DUYET' ? (
                  <Check className="w-5 h-5" />
                ) : (
                  <X className="w-5 h-5" />
                )}
              </div>
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {confirmModal.type === 'PHE_DUYET' ? 'Xác nhận phê duyệt' : 'Xác nhận từ chối'}
                </h3>
                <p className="text-xs text-slate-500">
                  Phiếu {formatCode(selectedPR)}
                </p>
              </div>
            </div>

            <p className="text-sm text-slate-600 leading-relaxed">
              {confirmModal.type === 'PHE_DUYET'
                ? `Bạn đang chuẩn bị phê duyệt yêu cầu "${selectedPR?.tieuDe}" với tổng ngân sách ${formatMoney(selectedPR?.tongTienDuKien)}.`
                : `Bạn có chắc chắn muốn từ chối yêu cầu "${selectedPR?.tieuDe}"? Hành động này sẽ yêu cầu nhân viên chỉnh sửa lại phiếu.`}
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmModal({ isOpen: false, type: 'PHE_DUYET' })}
                className="px-4 py-2 border border-slate-200 hover:bg-slate-50 rounded-lg text-sm font-medium text-slate-700 cursor-pointer transition-colors"
              >
                Hủy bỏ
              </button>

              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmDecision}
                className={`px-5 py-2 rounded-lg text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer transition-colors ${
                  confirmModal.type === 'PHE_DUYET'
                    ? 'bg-[#15803D] hover:bg-[#166534]'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {submitting && <RotateCcw className="w-4 h-4 animate-spin" />}
                <span>
                  {confirmModal.type === 'PHE_DUYET' ? 'Đồng ý phê duyệt' : 'Đồng ý từ chối'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL XÁC NHẬN PHÊ DUYỆT / TỪ CHỐI HÀNG LOẠT */}
      {batchModal.isOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 shadow-xl border border-slate-200 space-y-4 animate-operate-modal">
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                batchModal.type === 'PHE_DUYET' ? 'bg-indigo-100 text-indigo-700' : 'bg-rose-100 text-rose-700'
              }`}>
                {batchModal.type === 'PHE_DUYET' ? (
                  <CheckCircle2 className="w-5 h-5" />
                ) : (
                  <XCircle className="w-5 h-5" />
                )}
              </div>
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {batchModal.type === 'PHE_DUYET' ? 'Phê duyệt hàng loạt' : 'Từ chối hàng loạt'}
                </h3>
                <p className="text-xs text-slate-500">
                  Áp dụng cho {selectedPrIds.length} phiếu yêu cầu đã chọn
                </p>
              </div>
            </div>

            <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200 text-xs text-slate-700 space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500">Số lượng phiếu:</span>
                <span className="font-semibold text-slate-900">{selectedPrIds.length} phiếu</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Tổng ngân sách dự kiến:</span>
                <span className="font-semibold text-emerald-600 tabular-nums">{formatMoney(selectedTotalAmount)}</span>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">
                {batchModal.type === 'PHE_DUYET' ? 'Ý kiến phê duyệt (tùy chọn)' : 'Lý do từ chối (bắt buộc)'}
              </label>
              <textarea
                value={batchNote}
                onChange={(e) => setBatchNote(e.target.value)}
                rows={3}
                placeholder={batchModal.type === 'PHE_DUYET' ? 'Ghi chú phê duyệt hàng loạt' : 'Nhập lý do từ chối các phiếu này'}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 resize-none"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={batchSubmitting}
                onClick={() => setBatchModal({ isOpen: false, type: 'PHE_DUYET' })}
                className="px-4 py-2 border border-slate-200 hover:bg-slate-50 rounded-lg text-sm font-medium text-slate-700 cursor-pointer"
              >
                Hủy bỏ
              </button>

              <button
                type="button"
                disabled={batchSubmitting || (batchModal.type === 'TU_CHOI' && !batchNote.trim())}
                onClick={handleBatchConfirmAction}
                className={`px-5 py-2 rounded-lg text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer transition ${
                  batchModal.type === 'PHE_DUYET'
                    ? 'bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50'
                    : 'bg-rose-600 hover:bg-rose-700 disabled:opacity-50'
                }`}
              >
                {batchSubmitting && <RotateCcw className="w-4 h-4 animate-spin" />}
                <span>
                  {batchModal.type === 'PHE_DUYET' ? 'Xác nhận duyệt tất cả' : 'Xác nhận từ chối'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default ApprovalRequestsPage;
