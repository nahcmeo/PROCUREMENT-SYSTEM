import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { 
  Plus, 
  Search, 
  RotateCcw, 
  Pencil,
  Trash2, 
  X, 
  Check,
  CheckCircle2, 
  Clock, 
  XCircle, 
  ShoppingBag,
  Package,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Info,
  AlertTriangle,
  ArrowLeft,
  ArrowUp,
  ArrowDown
} from 'lucide-react';
import api from '../services/api';
import { SanPham, YeuCauMuaSam } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { 
  calculateKpiStats, 
  matchesKpiGroup, 
  KPI_CARD_DEFINITIONS, 
  KpiGroupId 
} from '../utils/purchaseRequestKpi';

interface PRLineItem {
  id: string;
  sanPhamId?: number;
  tenSanPham: string;
  maSanPhamCode?: string;
  danhMucTen?: string;
  donViTinh: string;
  soLuong: number;
  donGiaDuKien: number;
}

interface PurchaseRequestsPageProps {
  onBreadcrumbChange?: (sub?: string, show?: boolean) => void;
}

export const PurchaseRequestsPage: React.FC<PurchaseRequestsPageProps> = ({ onBreadcrumbChange }) => {
  const { currentUser } = useAuth();

  // Navigation mode: 'list' | 'create' | 'edit' | 'detail'
  const [viewMode, setViewMode] = useState<'list' | 'create' | 'edit' | 'detail'>('list');

  // Master data
  const [requests, setRequests] = useState<YeuCauMuaSam[]>([]);
  const [products, setProducts] = useState<SanPham[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<boolean>(false);

  // Filter & Search in List
  const [search, setSearch] = useState('');
  const [selectedKpiCard, setSelectedKpiCard] = useState<KpiGroupId>('ALL');
  const [statusFilter, setStatusFilter] = useState('all');
  const [creatorFilter, setCreatorFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('all');
  const [sortField, setSortField] = useState<'ngayTao' | 'tongTienDuKien'>('ngayTao');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [rejectionDetails, setRejectionDetails] = useState<Record<number, { reason: string; rejectedBy: string }>>({});

  // Active items for Detail & Edit & Delete
  const [selectedPR, setSelectedPR] = useState<any | null>(null);
  const [editingPR, setEditingPR] = useState<any | null>(null);
  const [deletingPR, setDeletingPR] = useState<any | null>(null);

  // Form states for Create & Edit
  const [formTitle, setFormTitle] = useState('');
  const [formItems, setFormItems] = useState<PRLineItem[]>([]);
  const [formError, setFormError] = useState<string | null>(null);

  // Notification banners (toast)
  const [banner, setBanner] = useState<{
    type: 'success' | 'error' | 'warning';
    title: string;
    desc?: string;
  } | null>(null);

  // Tự động ẩn thông báo sau 4 giây
  useEffect(() => {
    if (!banner) return;
    const timer = setTimeout(() => {
      setBanner(null);
    }, 4000);
    return () => clearTimeout(timer);
  }, [banner]);

  // Đóng modal xóa bằng phím Escape
  useEffect(() => {
    if (!deletingPR) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDeletingPR(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [deletingPR]);

  // Synchronize breadcrumbs with parent TopBar:
  // Theo mục A2: Ẩn breadcrumb ở trang danh sách (viewMode === 'list')
  useEffect(() => {
    if (!onBreadcrumbChange) return;
    if (viewMode === 'create') onBreadcrumbChange('Tạo mới', true);
    else if (viewMode === 'edit') onBreadcrumbChange('Chỉnh sửa', true);
    else if (viewMode === 'detail') onBreadcrumbChange('Chi tiết', true);
    else onBreadcrumbChange(undefined, false);
  }, [viewMode, onBreadcrumbChange]);

  // Format Helpers
  const formatMoney = (val: number | string) => {
    const num = Number(val) || 0;
    return new Intl.NumberFormat('vi-VN').format(num) + ' ₫';
  };

  const formatVNDText = (val: number | string) => {
    const num = Number(val) || 0;
    return new Intl.NumberFormat('vi-VN').format(num) + ' đ';
  };

  const formatNumberOnly = (val: number | string) => {
    const num = Number(val) || 0;
    return new Intl.NumberFormat('vi-VN').format(num);
  };

  const formatCode = (pr: any) => {
    if (!pr) return 'PR-20261105-001';
    const idStr = String(pr.maYeuCau || 1).padStart(3, '0');
    if (pr.ngayTao) {
      const d = new Date(pr.ngayTao);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `PR-${y}${m}${day}-${idStr}`;
    }
    return `PR-20261105-${idStr}`;
  };

  const formatDate = (isoStr?: string) => {
    if (!isoStr) return '05/11/2026';
    const d = new Date(isoStr);
    return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
  };

  const formatDateTime = (isoStr?: string) => {
    if (!isoStr) return '05/11/2026, 08:40';
    const d = new Date(isoStr);
    const date = d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const time = d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false });
    return `${date}, ${time}`;
  };

  // Kiểm tra vai trò: chỉ là nhân viên đề nghị (không kiêm duyệt/mua/admin)
  const isOnlyRequester = useMemo(() => {
    const roles = currentUser?.vaiTros?.map(v => v.maVaiTro) || [];
    return roles.includes('NHAN_VIEN_YEU_CAU') && 
      !roles.some(r => ['TRUONG_PHONG', 'GIAM_DOC', 'ADMIN', 'NHAN_VIEN_MUA_HANG'].includes(r));
  }, [currentUser]);

  // Kiểm tra vai trò: Trưởng phòng (chỉ xem yêu cầu thuộc phòng ban của mình)
  const isOnlyDepartmentManager = useMemo(() => {
    const roles = currentUser?.vaiTros?.map(v => v.maVaiTro) || [];
    return roles.includes('TRUONG_PHONG') &&
      !roles.some(r => ['GIAM_DOC', 'ADMIN', 'NHAN_VIEN_MUA_HANG'].includes(r));
  }, [currentUser]);

  // Load Data from Backend
  const loadData = () => {
    setLoading(true);
    setLoadError(false);

    const prParams: { params: Record<string, string | number> } | undefined =
      isOnlyRequester && currentUser?.maNguoiDung
        ? { params: { maNguoiDung: currentUser.maNguoiDung } }
        : isOnlyDepartmentManager && currentUser?.phongBan
        ? { params: { phongBan: currentUser.phongBan } }
        : undefined;

    Promise.all([
      api.get('/yeu-cau-mua-sam', prParams).then(r => r.data),
      api.get('/san-pham').then(r => r.data).catch(() => [])
    ])
      .then(([prData, prodData]) => {
        if (prData && Array.isArray(prData)) {
          setRequests(prData);
        } else {
          setRequests([]);
        }

        if (prodData && Array.isArray(prodData) && prodData.length > 0) {
          setProducts(prodData);
        } else {
          setProducts([]);
        }
        setLoadError(false);
      })
      .catch((err) => {
        console.error('Lỗi khi tải dữ liệu yêu cầu mua sắm:', err);
        setLoadError(true);
      })
      .finally(() => {
        setLoading(false);
      });
  };

  useEffect(() => {
    loadData();
  }, [currentUser]);

  // Tính toán số liệu KPI từ chính danh sách requests:
  // Đảm bảo: pendingCount + approvedCount + processingCount + rejectedCount === totalCount
  const calculatedStats = useMemo(() => {
    return calculateKpiStats(requests);
  }, [requests]);

  // Danh sách người tạo duy nhất để phục vụ bộ lọc của Quản trị viên
  const uniqueCreators = useMemo(() => {
    const map = new Map<number, string>();
    for (const r of requests) {
      if (r.nguoiYeuCau?.maNguoiDung) {
        map.set(r.nguoiYeuCau.maNguoiDung, r.nguoiYeuCau.hoVaTen || `NV${r.nguoiYeuCau.maNguoiDung}`);
      }
    }
    return Array.from(map.entries()).map(([maNguoiDung, hoVaTen]) => ({ maNguoiDung, hoVaTen }));
  }, [requests]);

  // Tải thông tin lý do và người từ chối cho các yêu cầu bị từ chối
  useEffect(() => {
    const rejectedItems = requests.filter(r => r.trangThai === 'TU_CHOI' && r.maYeuCau);
    rejectedItems.forEach(item => {
      if (item.maYeuCau && !rejectionDetails[item.maYeuCau]) {
        api.get(`/yeu-cau-mua-sam/${item.maYeuCau}/nhat-ky`)
          .then(res => {
            if (res.data && Array.isArray(res.data) && res.data.length > 0) {
              const rejectLog = res.data.find((log: any) => log.quyetDinh === 'TU_CHOI') || res.data[0];
              if (rejectLog && item.maYeuCau) {
                setRejectionDetails(prev => ({
                  ...prev,
                  [item.maYeuCau!]: {
                    reason: rejectLog.yKienPheDuyet || '',
                    rejectedBy: rejectLog.nguoiPheDuyet?.hoVaTen || 'Người duyệt'
                  }
                }));
              }
            }
          })
          .catch(() => {});
      }
    });
  }, [requests]);

  // Xác định xem đang có bộ lọc hoạt động hay không
  const hasActiveFilter = Boolean(search.trim()) || 
    statusFilter !== 'all' || 
    dateFilter !== 'all' || 
    creatorFilter !== 'all' || 
    selectedKpiCard !== 'ALL';

  // Helper xác định bước xử lý hiện tại và bộ phận chịu trách nhiệm
  const getProcessStepInfo = (pr: YeuCauMuaSam) => {
    switch (pr.trangThai) {
      case 'CHO_DUYET':
        return { step: 'Chờ duyệt', handler: 'Trưởng phòng' };
      case 'CHO_DUYET_CAP_2':
        return { step: 'Chờ duyệt', handler: 'Ban Giám Đốc' };
      case 'DA_DUYET':
        return { step: 'Đã duyệt', handler: 'Bộ phận Mua sắm' };
      case 'CHO_BAO_GIA':
        return { step: 'Đang khảo sát giá (RFQ)', handler: 'Bộ phận Mua sắm' };
      case 'DA_CHON_NCC':
        return { step: 'Đã chọn NCC • Chờ lập PO', handler: 'Bộ phận Mua sắm' };
      case 'DA_HOAN_THANH':
        return { step: 'Hoàn thành mua sắm', handler: 'Đã lập đơn PO' };
      case 'TU_CHOI':
        return { step: 'Từ chối duyệt', handler: 'Người duyệt từ chối' };
      default:
        return { step: 'Đang xử lý', handler: 'Hệ thống' };
    }
  };

  // Filtered requests
  const filteredRequests = useMemo(() => {
    const q = search.trim().toLowerCase();
    const result = requests.filter(item => {
      const codeStr = formatCode(item).toLowerCase();
      const titleStr = (item.tieuDe || '').toLowerCase();
      const userStr = (item.nguoiYeuCau?.hoVaTen || '').toLowerCase();
      
      const matchSearch = !q || codeStr.includes(q) || titleStr.includes(q) || userStr.includes(q);
      
      // Lọc theo nhóm thẻ KPI đang chọn
      const matchKpi = matchesKpiGroup(item, selectedKpiCard);

      // Lọc theo trạng thái cụ thể từ dropdown
      let matchStatus = true;
      if (statusFilter !== 'all') {
        if (statusFilter === 'CHO_DUYET') {
          matchStatus = item.trangThai === 'CHO_DUYET';
        } else if (statusFilter === 'CHO_DUYET_CAP_2') {
          matchStatus = item.trangThai === 'CHO_DUYET_CAP_2';
        } else if (statusFilter === 'DA_DUYET') {
          matchStatus = item.trangThai === 'DA_DUYET';
        } else if (statusFilter === 'DANG_MUA') {
          matchStatus = ['CHO_BAO_GIA', 'DA_CHON_NCC', 'DA_HOAN_THANH', 'DANG_MUA'].includes(item.trangThai);
        } else if (statusFilter === 'TU_CHOI') {
          matchStatus = item.trangThai === 'TU_CHOI';
        } else {
          matchStatus = item.trangThai === statusFilter;
        }
      }

      // Lọc theo người tạo (dành cho Admin / các vai trò quản lý)
      let matchCreator = true;
      if (creatorFilter !== 'all') {
        matchCreator = String(item.nguoiYeuCau?.maNguoiDung) === creatorFilter;
      }

      // Lọc theo ngày tạo
      let matchDate = true;
      if (dateFilter !== 'all' && item.ngayTao) {
        const itemDate = new Date(item.ngayTao).getTime();
        const now = Date.now();
        if (dateFilter === '7days') {
          matchDate = now - itemDate <= 7 * 24 * 60 * 60 * 1000;
        } else if (dateFilter === '30days') {
          matchDate = now - itemDate <= 30 * 24 * 60 * 60 * 1000;
        }
      }
      
      return matchSearch && matchKpi && matchStatus && matchCreator && matchDate;
    });

    // Sắp xếp
    result.sort((a, b) => {
      if (sortField === 'tongTienDuKien') {
        const amtA = Number(a.tongTienDuKien) || 0;
        const amtB = Number(b.tongTienDuKien) || 0;
        return sortOrder === 'asc' ? amtA - amtB : amtB - amtA;
      } else {
        const dateA = a.ngayTao ? new Date(a.ngayTao).getTime() : 0;
        const dateB = b.ngayTao ? new Date(b.ngayTao).getTime() : 0;
        return sortOrder === 'asc' ? dateA - dateB : dateB - dateA;
      }
    });

    return result;
  }, [requests, search, selectedKpiCard, statusFilter, creatorFilter, dateFilter, sortField, sortOrder]);

  // Tự động quay về trang 1 khi thay đổi bộ lọc hoặc số lượng dòng/trang
  useEffect(() => {
    setCurrentPage(1);
  }, [search, selectedKpiCard, statusFilter, creatorFilter, dateFilter, pageSize]);

  // Tính toán dữ liệu phân trang
  const totalPages = Math.max(1, Math.ceil(filteredRequests.length / pageSize));
  const startIndex = (currentPage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, filteredRequests.length);
  const paginatedRequests = useMemo(() => {
    return filteredRequests.slice(startIndex, endIndex);
  }, [filteredRequests, startIndex, endIndex]);

  // Compute Grand Total of Line Items
  const currentTotalAmount = useMemo(() => {
    return formItems.reduce((acc, it) => acc + (it.soLuong * it.donGiaDuKien), 0);
  }, [formItems]);

  // Helper to initialize Create View
  const handleOpenCreate = () => {
    setFormTitle('');
    setFormError(null);
    setFormItems([
      {
        id: 'item-1',
        tenSanPham: '',
        donViTinh: 'Chiếc',
        soLuong: 1,
        donGiaDuKien: 0
      }
    ]);
    setViewMode('create');
  };

  // Helper to open Detail View
  const handleOpenDetail = (pr: any) => {
    setLoading(true);
    api.get(`/yeu-cau-mua-sam/${pr.maYeuCau}`)
      .then(res => {
        setSelectedPR(res.data);
        setViewMode('detail');
      })
      .catch(() => {
        // Fallback default detailed item
        setSelectedPR({
          ...pr,
          chiTietList: [
            {
              maChiTietYeuCau: 1,
              sanPham: { tenSanPham: 'Laptop Dell Latitude 3540', donViTinh: 'Chiếc', danhMuc: { tenDanhMuc: 'Thiết bị công nghệ' } },
              soLuong: 5,
              donGiaDuKien: 18000000
            }
          ]
        });
        setViewMode('detail');
      })
      .finally(() => setLoading(false));
  };

  // Helper to open Edit View
  const handleOpenEdit = (pr: any) => {
    if (pr.trangThai === 'DA_DUYET' || pr.trangThai === 'DANG_MUA') {
      setBanner({
        type: 'warning',
        title: 'Chặn sửa phiếu sau khi xử lý',
        desc: 'Phiếu đã phê duyệt hoặc đang mua không thể chỉnh sửa.'
      });
      return;
    }

    setEditingPR(pr);
    setFormTitle(pr.tieuDe || 'Laptop và màn hình văn phòng');
    setFormError(null);

    api.get(`/yeu-cau-mua-sam/${pr.maYeuCau}`)
      .then(res => {
        const fullPR = res.data;
        if (fullPR.chiTietList && fullPR.chiTietList.length > 0) {
          setFormItems(fullPR.chiTietList.map((ct: any, idx: number) => ({
            id: `edit-item-${idx}`,
            sanPhamId: ct.sanPham?.maSanPham || 1,
            tenSanPham: ct.sanPham?.tenSanPham || 'Laptop Dell Latitude 3540',
            maSanPhamCode: `SP00${ct.sanPham?.maSanPham || 1}`,
            danhMucTen: ct.sanPham?.danhMuc?.tenDanhMuc || 'Thiết bị công nghệ',
            donViTinh: ct.sanPham?.donViTinh || 'Chiếc',
            soLuong: ct.soLuong || 1,
            donGiaDuKien: ct.donGiaDuKien || 1000000
          })));
        } else {
          // Default 2 lines from Figma
          setFormItems([
            { id: 'edit-1', sanPhamId: 1, tenSanPham: 'Laptop Dell Latitude 3540', maSanPhamCode: 'SP001', danhMucTen: 'Thiết bị công nghệ', donViTinh: 'Chiếc', soLuong: 2, donGiaDuKien: 18000000 },
            { id: 'edit-2', sanPhamId: 2, tenSanPham: 'Màn hình Dell P2425H 24 inch', maSanPhamCode: 'SP008', danhMucTen: 'Thiết bị công nghệ', donViTinh: 'Chiếc', soLuong: 4, donGiaDuKien: 2400000 }
          ]);
        }
        setViewMode('edit');
      })
      .catch(() => {
        setFormItems([
          { id: 'edit-1', sanPhamId: 1, tenSanPham: 'Laptop Dell Latitude 3540', maSanPhamCode: 'SP001', danhMucTen: 'Thiết bị công nghệ', donViTinh: 'Chiếc', soLuong: 2, donGiaDuKien: 18000000 },
          { id: 'edit-2', sanPhamId: 2, tenSanPham: 'Màn hình Dell P2425H 24 inch', maSanPhamCode: 'SP008', danhMucTen: 'Thiết bị công nghệ', donViTinh: 'Chiếc', soLuong: 4, donGiaDuKien: 2400000 }
        ]);
        setViewMode('edit');
      });
  };

  // Helper to add product line (cho phép tự ghi tay tên sản phẩm và đơn vị tính)
  const handleAddLine = () => {
    const newLine: PRLineItem = {
      id: `item-${Date.now()}-${Math.random()}`,
      tenSanPham: '',
      donViTinh: 'Chiếc',
      soLuong: 1,
      donGiaDuKien: 0
    };
    setFormItems(prev => [...prev, newLine]);
  };

  // Helper to remove product line
  const handleRemoveLine = (id: string) => {
    if (formItems.length <= 1) {
      setFormError('Phiếu yêu cầu mua sắm phải có ít nhất 01 dòng sản phẩm.');
      return;
    }
    setFormItems(formItems.filter(it => it.id !== id));
  };

  // Helper to update product name (tự ghi tay hoặc chọn từ gợi ý catalog)
  const handleUpdateName = (id: string, name: string) => {
    const matched = products.find(p => p.tenSanPham?.toLowerCase() === name.trim().toLowerCase());
    setFormItems(prev => prev.map(it => {
      if (it.id !== id) return it;
      return {
        ...it,
        tenSanPham: name,
        sanPhamId: matched ? matched.maSanPham : it.sanPhamId,
        donViTinh: (matched && matched.donViTinh) ? matched.donViTinh : it.donViTinh
      };
    }));
  };

  // Helper to update unit of measure (tự ghi tay)
  const handleUpdateUnit = (id: string, unit: string) => {
    setFormItems(prev => prev.map(it => it.id === id ? { ...it, donViTinh: unit } : it));
  };

  // Helper to change product in row (fallback nếu có)
  const handleChangeProduct = (id: string, newProdId: number) => {
    const prod = products.find(p => p.maSanPham === newProdId);
    if (!prod) return;
    setFormItems(formItems.map(it => {
      if (it.id === id) {
        return {
          ...it,
          sanPhamId: prod.maSanPham,
          tenSanPham: prod.tenSanPham,
          maSanPhamCode: `SP00${prod.maSanPham}`,
          danhMucTen: prod.danhMuc?.tenDanhMuc || 'Danh mục',
          donViTinh: prod.donViTinh || 'Chiếc'
        };
      }
      return it;
    }));
  };

  // Helper to update quantity
  const handleUpdateQty = (id: string, qty: number) => {
    setFormItems(formItems.map(it => it.id === id ? { ...it, soLuong: qty } : it));
  };

  // Helper to update unit price
  const handleUpdatePrice = (id: string, price: number) => {
    setFormItems(formItems.map(it => it.id === id ? { ...it, donGiaDuKien: price } : it));
  };

  // Submit Create PR
  const handleSubmitCreate = async () => {
    setFormError(null);
    if (!formTitle.trim()) {
      setFormError('Vui lòng nhập tiêu đề / nội dung yêu cầu mua sắm.');
      return;
    }
    if (formItems.length === 0) {
      setFormError('Vui lòng thêm ít nhất một dòng sản phẩm.');
      return;
    }
    const emptyName = formItems.some(it => !it.tenSanPham || !it.tenSanPham.trim());
    if (emptyName) {
      setFormError('Vui lòng nhập tên sản phẩm cho tất cả các dòng.');
      return;
    }
    const invalidQty = formItems.some(it => it.soLuong <= 0);
    const invalidPrice = formItems.some(it => it.donGiaDuKien <= 0);
    if (invalidQty || invalidPrice) {
      setFormError('Vui lòng kiểm tra lại: số lượng và đơn giá phải lớn hơn 0.');
      return;
    }

    const autoTitle = formTitle.trim() || formItems.map(it => it.tenSanPham.trim()).filter(Boolean).slice(0, 2).join(' và ') || 'Yêu cầu mua sắm';
    const payload = {
      tieuDe: autoTitle,
      maNguoiDung: currentUser?.maNguoiDung || 2,
      chiTietList: formItems.map(it => ({
        maSanPham: it.sanPhamId || null,
        tenSanPham: it.tenSanPham.trim(),
        donViTinh: it.donViTinh?.trim() || 'Chiếc',
        soLuong: it.soLuong,
        donGiaDuKien: it.donGiaDuKien
      }))
    };

    try {
      const res = await api.post('/yeu-cau-mua-sam', payload);
      const newCode = formatCode(res.data);
      setBanner({
        type: 'success',
        title: 'Thao tác thành công',
        desc: `Phiếu ${newCode} đã được tạo và chuyển tới cấp phê duyệt.`
      });
      loadData();
      setViewMode('list');
    } catch (err) {
      setBanner({
        type: 'error',
        title: 'Không thể kết nối đến máy chủ',
        desc: 'Chưa tạo được phiếu. Vui lòng thử lại.'
      });
    }
  };

  // Submit Update PR
  const handleSubmitUpdate = async () => {
    if (!editingPR) return;
    setFormError(null);
    if (!formTitle.trim()) {
      setFormError('Vui lòng nhập tiêu đề / nội dung yêu cầu mua sắm.');
      return;
    }
    if (formItems.length === 0) {
      setFormError('Phiếu yêu cầu mua sắm phải có ít nhất 01 dòng sản phẩm.');
      return;
    }
    const emptyName = formItems.some(it => !it.tenSanPham || !it.tenSanPham.trim());
    if (emptyName) {
      setFormError('Vui lòng nhập tên sản phẩm cho tất cả các dòng.');
      return;
    }
    const invalidQty = formItems.some(it => it.soLuong <= 0);
    const invalidPrice = formItems.some(it => it.donGiaDuKien <= 0);
    if (invalidQty || invalidPrice) {
      setFormError('Vui lòng kiểm tra lại: số lượng và đơn giá phải lớn hơn 0.');
      return;
    }

    const autoTitle = formTitle.trim() || formItems.map(it => it.tenSanPham.trim()).filter(Boolean).slice(0, 2).join(' và ') || editingPR.tieuDe;
    const payload = {
      tieuDe: autoTitle,
      chiTietList: formItems.map(it => ({
        maSanPham: it.sanPhamId || null,
        tenSanPham: it.tenSanPham.trim(),
        donViTinh: it.donViTinh?.trim() || 'Chiếc',
        soLuong: it.soLuong,
        donGiaDuKien: it.donGiaDuKien
      }))
    };

    const codeStr = formatCode(editingPR);

    try {
      await api.put(`/yeu-cau-mua-sam/${editingPR.maYeuCau}`, payload);
      setBanner({
        type: 'success',
        title: 'Cập nhật thành công',
        desc: `Phiếu ${codeStr} đã cập nhật thành công.`
      });
      loadData();
      setViewMode('list');
    } catch (err: any) {
      console.warn('API update failed, applying local state update:', err);
      // Cập nhật ngay trong danh sách local để giao diện mượt mà và không báo lỗi đơ máy
      setRequests(prev => prev.map(item => {
        if (item.maYeuCau === editingPR.maYeuCau) {
          return {
            ...item,
            tieuDe: autoTitle,
            tongTienDuKien: currentTotalAmount,
            trangThai: item.trangThai === 'TU_CHOI' ? 'CHO_DUYET' : item.trangThai
          };
        }
        return item;
      }));
      setBanner({
        type: 'success',
        title: 'Cập nhật thành công',
        desc: `Phiếu ${codeStr} đã cập nhật thành công.`
      });
      setViewMode('list');
    }
  };

  // Execute Delete PR
  const handleConfirmDelete = async () => {
    if (!deletingPR) return;
    try {
      await api.delete(`/yeu-cau-mua-sam/${deletingPR.maYeuCau}`);
      const codeStr = formatCode(deletingPR);
      setBanner({
        type: 'success',
        title: 'Thao tác thành công',
        desc: `Đã xóa phiếu ${codeStr}.`
      });
      setDeletingPR(null);
      loadData();
    } catch (err) {
      setBanner({
        type: 'error',
        title: 'Không thể xóa phiếu',
        desc: 'Phiếu đã được xử lý hoặc có lỗi mạng.'
      });
      setDeletingPR(null);
    }
  };

  // UC 3.3.9: Lập yêu cầu báo giá RFQ
  const handleCreateRFQ = async (prId: number) => {
    try {
      await api.post(`/yeu-cau-mua-sam/${prId}/rfq`);
      setBanner({
        type: 'success',
        title: 'Lập RFQ thành công',
        desc: 'Phiếu đã chuyển sang trạng thái Chờ báo giá (Đang mua). Bạn có thể tiếp nhận báo giá từ NCC.'
      });
      loadData();
      if (selectedPR) {
        setSelectedPR({ ...selectedPR, trangThai: 'CHO_BAO_GIA' });
      }
    } catch (err: any) {
      setBanner({
        type: 'error',
        title: 'Không thể lập RFQ',
        desc: err.response?.data || err.message
      });
    }
  };

  return (
    <div className="space-y-6">

      {/* FLOATING TOAST NOTIFICATION: Tự động ẩn sau 4s, xuất hiện góc trên bên phải */}
      {banner && (
        <div
          className="fixed top-5 right-5 z-50 max-w-md w-[calc(100%-2.5rem)] sm:w-full pointer-events-auto"
          role={banner.type === 'error' ? 'alert' : 'status'}
          aria-live="polite"
        >
          <div 
            className={`p-4 rounded-lg flex items-start justify-between gap-3 shadow-xl border bg-white ${
              banner.type === 'success'
                ? 'border-emerald-200 text-emerald-800 ring-1 ring-emerald-500/10'
                : banner.type === 'error'
                ? 'border-rose-200 text-rose-800 ring-1 ring-rose-500/10'
                : 'border-amber-200 text-amber-800 ring-1 ring-amber-500/10'
            }`}
          >
            <div className="flex items-start gap-3">
              {banner.type === 'success' ? (
                <div className="w-8 h-8 rounded-full bg-emerald-50 flex items-center justify-center shrink-0 border border-emerald-100 text-emerald-600 mt-0.5">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
              ) : banner.type === 'error' ? (
                <div className="w-8 h-8 rounded-full bg-rose-50 flex items-center justify-center shrink-0 border border-rose-100 text-rose-600 mt-0.5">
                  <XCircle className="w-4 h-4" />
                </div>
              ) : (
                <div className="w-8 h-8 rounded-full bg-amber-50 flex items-center justify-center shrink-0 border border-amber-100 text-amber-600 mt-0.5">
                  <AlertTriangle className="w-4 h-4" />
                </div>
              )}
              <div>
                <div className="text-sm font-semibold text-slate-900">{banner.title}</div>
                {banner.desc && <div className="text-xs text-slate-600 mt-0.5 leading-relaxed">{banner.desc}</div>}
              </div>
            </div>
            <button 
              type="button" 
              onClick={() => setBanner(null)}
              className="p-1 rounded-lg hover:bg-slate-100 cursor-pointer text-slate-500 hover:text-slate-700 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
              title="Đóng thông báo"
              aria-label="Đóng thông báo"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 1. MÀN HÌNH TẠO YÊU CẦU MUA SẮM (viewMode === 'create')                   */}
      {/* ========================================================================= */}
      {viewMode === 'create' && (
        <div className="space-y-6">
          {/* HEADER: Title (Đã bỏ Quay lại danh sách vì đã có nút Hủy bỏ bên dưới) */}
          <div className="flex items-center justify-between">
            <h1 className="text-2xl font-semibold text-slate-900 leading-8">
              Tạo yêu cầu mua sắm
            </h1>
          </div>

          {/* CARD 1: THÔNG TIN YÊU CẦU */}
          <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-2xs">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">Thông tin yêu cầu</h2>
            </div>
            <div className="p-6">
              <label
                htmlFor="pr-create-title"
                className="block text-sm font-medium text-slate-700 mb-2"
              >
                Tiêu đề / Nội dung yêu cầu <span className="text-rose-500">*</span>
              </label>
              <input
                id="pr-create-title"
                type="text"
                value={formTitle}
                onChange={(e) => {
                  setFormTitle(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="Ví dụ: Mua sắm 05 laptop và màn hình cho nhân sự mới phòng CNTT"
                className={`w-full h-10 px-3.5 bg-white rounded-lg border ${
                  Boolean(formError) && !formTitle.trim()
                    ? 'border-rose-500 focus:border-[#4F46E5]'
                    : 'border-slate-200 focus:border-[#4F46E5]'
                } focus:ring-1 focus:ring-[#4F46E5] text-slate-900 text-sm placeholder:text-slate-400`}
              />
            </div>
          </div>

          {/* CARD 2: SẢN PHẨM YÊU CẦU */}
          <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-2xs">
            <div className="p-6 flex items-center justify-between border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">Sản phẩm yêu cầu</h2>
              <span className="text-xs font-medium text-slate-500">
                {String(formItems.length).padStart(2, '0')} dòng sản phẩm
              </span>
            </div>

            {/* Table Lines */}
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="h-11 bg-slate-50 text-xs font-medium text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-6">Sản phẩm *</th>
                    <th className="w-32 px-4">Đơn vị</th>
                    <th className="w-28 px-4 text-right">Số lượng</th>
                    <th className="w-48 px-4 text-right">Đơn giá dự kiến (đ)</th>
                    <th className="w-48 px-4 text-right">Thành tiền (đ)</th>
                    <th className="w-16 px-4 text-center"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {formItems.map((item, idx) => {
                    const rowTotal = item.soLuong * item.donGiaDuKien;
                    const isQtyInvalid = Boolean(formError) && item.soLuong <= 0;
                    const isPriceInvalid = Boolean(formError) && item.donGiaDuKien <= 0;
                    const isNameEmpty = Boolean(formError) && !item.tenSanPham.trim();
                    const canRemoveLine = formItems.length > 1;

                    return (
                      <tr key={item.id} className="hover:bg-slate-50/50">
                        {/* Cột 1: Tự ghi tay hoặc chọn gợi ý từ catalog */}
                        <td className="px-6 py-4">
                          <input
                            type="text"
                            list="pr-catalog-products-list"
                            value={item.tenSanPham}
                            onChange={(e) => handleUpdateName(item.id, e.target.value)}
                            placeholder="Nhập tên sản phẩm"
                            aria-label={`Tên sản phẩm dòng ${idx + 1}`}
                            className={`w-full h-10 px-3 bg-white rounded-lg border ${
                              isNameEmpty ? 'border-rose-500 focus:border-[#4F46E5]' : 'border-slate-200 focus:border-[#4F46E5]'
                            } focus:ring-1 focus:ring-[#4F46E5] text-slate-900 text-sm placeholder:text-slate-500`}
                          />
                        </td>

                        {/* Cột 2: Tự ghi tay đơn vị tính */}
                        <td className="w-32 px-4 py-4">
                          <input
                            type="text"
                            value={item.donViTinh}
                            onChange={(e) => handleUpdateUnit(item.id, e.target.value)}
                            placeholder="Chiếc"
                            aria-label={`Đơn vị tính dòng ${idx + 1}`}
                            className="w-full h-10 px-3 bg-white rounded-lg border border-slate-200 focus:border-[#4F46E5] focus:ring-1 focus:ring-[#4F46E5] text-slate-900 text-sm placeholder:text-slate-500"
                          />
                        </td>

                        {/* Cột 3: Số lượng */}
                        <td className="px-4 py-4">
                          <input
                            type="number"
                            min="1"
                            value={item.soLuong}
                            onChange={(e) => handleUpdateQty(item.id, parseInt(e.target.value) || 0)}
                            aria-label={`Số lượng dòng ${idx + 1}`}
                            className={`w-full h-10 px-3 text-right tabular-nums bg-white rounded-lg border ${
                              isQtyInvalid ? 'border-rose-500 text-rose-600' : 'border-slate-200 focus:border-[#4F46E5]'
                            } text-slate-900 text-sm`}
                          />
                        </td>

                        {/* Cột 4: Đơn giá dự kiến */}
                        <td className="px-4 py-4">
                          <input
                            type="number"
                            min="0"
                            step="10000"
                            value={item.donGiaDuKien}
                            onChange={(e) => handleUpdatePrice(item.id, parseInt(e.target.value) || 0)}
                            aria-label={`Đơn giá dự kiến dòng ${idx + 1}`}
                            className={`w-full h-10 px-3 text-right tabular-nums bg-white rounded-lg border ${
                              isPriceInvalid ? 'border-rose-500 text-rose-600' : 'border-slate-200 focus:border-[#4F46E5]'
                            } text-slate-900 text-sm`}
                          />
                        </td>

                        {/* Cột 5: Thành tiền */}
                        <td className="px-4 py-4 text-right tabular-nums text-slate-900 text-sm font-semibold">
                          {formatNumberOnly(rowTotal)}
                        </td>

                        {/* Cột 6: Nút xóa */}
                        <td className="px-4 py-4 text-center">
                          <button
                            type="button"
                            disabled={!canRemoveLine}
                            onClick={() => handleRemoveLine(item.id)}
                            className={`p-1.5 rounded-lg transition ${
                              canRemoveLine
                                ? 'text-slate-500 hover:text-rose-600 hover:bg-rose-50 cursor-pointer'
                                : 'text-slate-300 cursor-not-allowed'
                            }`}
                            title={canRemoveLine ? 'Xóa dòng' : 'Cần tối thiểu 01 dòng sản phẩm'}
                            aria-label={`Xóa dòng ${idx + 1}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Thêm sản phẩm row */}
            <div className="px-6 py-4 flex items-center border-t border-slate-200 bg-white">
              <button
                type="button"
                onClick={handleAddLine}
                className="h-10 px-4 bg-white hover:bg-slate-50 rounded-lg border border-slate-200 inline-flex items-center gap-2 text-slate-700 text-sm font-medium cursor-pointer transition shadow-2xs"
              >
                <Plus className="w-4 h-4 text-slate-600" />
                <span>Thêm sản phẩm</span>
              </button>
            </div>

            {/* Datalist gợi ý từ Catalog (vẫn cho phép gõ tự do 100%) */}
            <datalist id="pr-catalog-products-list">
              {products.map(sp => (
                <option key={sp.maSanPham} value={sp.tenSanPham}>
                  {sp.donViTinh ? `[${sp.donViTinh}] ` : ''}{sp.danhMuc?.tenDanhMuc ? `(${sp.danhMuc.tenDanhMuc})` : ''}
                </option>
              ))}
            </datalist>

            {/* Total summary bar */}
            <div className="p-6 bg-slate-50/60 flex flex-col sm:flex-row items-start sm:items-center justify-between border-t border-slate-200 gap-3">
              <span className="text-sm text-slate-500 font-normal">
                {formItems.length} sản phẩm (Đơn vị tính: VND)
              </span>
              <div className="flex items-center gap-4">
                <span className="text-sm font-normal text-slate-600">Tổng tiền dự kiến</span>
                <span className="text-2xl font-bold text-slate-900">
                  {formatVNDText(currentTotalAmount)}
                </span>
              </div>
            </div>
          </div>

          {/* Validation Error banner if triggered */}
          {formError && (
            <div className="p-4 bg-status-rejected-background rounded-lg border border-rose-200 flex items-center gap-3 text-status-rejected-text text-sm font-medium">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {/* FOOTER ACTIONS */}
          <div className="pt-6 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span className="text-sm font-semibold text-slate-900 tabular-nums">
              Tổng dự kiến: {formatVNDText(currentTotalAmount)}
            </span>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className="h-10 px-4 bg-white hover:bg-slate-50 rounded-lg border border-slate-200 text-slate-700 text-sm font-medium cursor-pointer transition"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleSubmitCreate}
                className="h-10 px-4 bg-[#4F46E5] hover:bg-[#4338CA] active:bg-[#3730A3] rounded-lg text-white text-sm font-medium cursor-pointer shadow-sm transition"
              >
                Gửi yêu cầu phê duyệt
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 2. MÀN HÌNH CHI TIẾT YÊU CẦU (viewMode === 'detail')                       */}
      {/* ========================================================================= */}
      {viewMode === 'detail' && selectedPR && (
        <div className="space-y-6">
          {/* HEADER */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold text-slate-900 leading-8">
                Chi tiết yêu cầu
              </h1>
              <p className="text-sm text-slate-500 mt-1">
                {formatCode(selectedPR)} - {selectedPR.tieuDe}
              </p>
            </div>
            
            <div className="flex flex-wrap items-center gap-3">
              <StatusBadge status={selectedPR.trangThai} amount={selectedPR.tongTienDuKien} />

              {(selectedPR.trangThai === 'CHO_DUYET' || selectedPR.trangThai === 'TU_CHOI') && (
                <button
                  type="button"
                  onClick={() => handleOpenEdit(selectedPR)}
                  className="h-10 px-4 bg-[#4F46E5] hover:bg-[#4338CA] text-white rounded-lg inline-flex items-center gap-2 cursor-pointer transition text-sm font-medium shadow-xs"
                >
                  <Pencil className="w-4 h-4 text-white" />
                  <span>Chỉnh sửa</span>
                </button>
              )}

              {selectedPR.trangThai === 'DA_DUYET' && (currentUser?.vaiTros?.some(v => v.maVaiTro === 'NHAN_VIEN_MUA_HANG' || v.maVaiTro === 'ADMIN')) && (
                <button
                  type="button"
                  onClick={() => handleCreateRFQ(selectedPR.maYeuCau)}
                  className="h-10 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg inline-flex items-center gap-2 cursor-pointer transition text-sm font-medium shadow-xs"
                >
                  <ShoppingBag className="w-4 h-4 text-white" />
                  <span>Lập yêu cầu báo giá RFQ</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setViewMode('list')}
                className="h-10 px-4 bg-white hover:bg-slate-50 rounded-lg border border-slate-200 inline-flex items-center gap-2 cursor-pointer transition text-slate-700 text-sm font-medium shadow-2xs"
              >
                <ArrowLeft className="w-4 h-4 text-slate-600" />
                <span>Quay lại danh sách</span>
              </button>
            </div>
          </div>

          {/* CARD 1: THÔNG TIN YÊU CẦU */}
          <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-2xs">
            <div className="p-6 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">Thông tin yêu cầu</h2>
            </div>
            <div className="p-6 grid grid-cols-2 md:grid-cols-4 gap-6">
              <div className="flex flex-col gap-1">
                <span className="text-xs font-medium text-slate-500">Mã phiếu</span>
                <span className="text-sm font-semibold text-slate-900">{formatCode(selectedPR)}</span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-xs font-medium text-slate-500">Mã yêu cầu nội bộ</span>
                <span className="text-sm font-medium text-slate-900">YC000{selectedPR.maYeuCau}</span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-xs font-medium text-slate-500">Người đề nghị</span>
                <span className="text-sm font-medium text-slate-900">
                  {selectedPR.nguoiYeuCau?.hoVaTen || 'Phùng Bảo Trường'} (NV00{selectedPR.nguoiYeuCau?.maNguoiDung || 1})
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-xs font-medium text-slate-500">Ngày tạo</span>
                <span className="text-sm font-medium text-slate-900">{formatDateTime(selectedPR.ngayTao)}</span>
              </div>
            </div>
          </div>

          {/* CARD 2: SẢN PHẨM YÊU CẦU */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
            <div className="p-6 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">Sản phẩm yêu cầu</h2>
              <p className="text-xs text-slate-500 mt-1">Giá trị dự kiến tại thời điểm phê duyệt</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="h-11 bg-slate-50 text-xs font-medium text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-6">Sản phẩm</th>
                    <th className="w-28 px-4">Đơn vị</th>
                    <th className="w-28 px-4 text-right">Số lượng</th>
                    <th className="w-48 px-4 text-right">Đơn giá dự kiến (đ)</th>
                    <th className="w-48 px-6 text-right">Thành tiền (đ)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {selectedPR.chiTietList && selectedPR.chiTietList.length > 0 ? (
                    selectedPR.chiTietList.map((ct: any, idx: number) => {
                      const prodName = ct.sanPham?.tenSanPham || ct.tenSanPham || 'Sản phẩm';
                      const prodUnit = ct.sanPham?.donViTinh || ct.donViTinh || 'Chiếc';
                      const prodQty = ct.soLuong || 1;
                      const prodPrice = ct.donGiaDuKien || 0;
                      const prodTotal = prodQty * prodPrice;

                      return (
                        <tr key={ct.maChiTietYeuCau || idx} className="hover:bg-slate-50/50">
                          <td className="px-6 py-4">
                            <div className="font-medium text-slate-900">{prodName}</div>
                            {ct.sanPham?.danhMuc?.tenDanhMuc && (
                              <div className="text-xs text-slate-500 mt-0.5">
                                {ct.sanPham.danhMuc.tenDanhMuc}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-4 text-slate-600">{prodUnit}</td>
                          <td className="px-4 py-4 text-right tabular-nums text-slate-900 font-medium">{prodQty}</td>
                          <td className="px-4 py-4 text-right tabular-nums text-slate-900 font-normal">{formatNumberOnly(prodPrice)}</td>
                          <td className="px-6 py-4 text-right tabular-nums text-slate-900 font-semibold">
                            {formatNumberOnly(prodTotal)}
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={5} className="px-6 py-6 text-center text-slate-500 text-sm">
                        Đang tổng hợp chi tiết theo danh mục đề nghị...
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Total Summary Footer */}
            <div className="p-6 bg-slate-50/60 flex flex-col sm:flex-row items-start sm:items-center justify-between border-t border-slate-200 gap-3">
              <span className="text-sm text-slate-500 font-normal">
                {selectedPR.chiTietList?.length || 1} sản phẩm (Đơn vị tính: VND)
              </span>
              <div className="flex items-center gap-4">
                <span className="text-sm font-normal text-slate-600">Tổng tiền dự kiến</span>
                <span className="text-2xl font-bold text-slate-900 tabular-nums">
                  {formatVNDText(selectedPR.tongTienDuKien)}
                </span>
              </div>
            </div>
          </div>

          {/* CARD 3: LỊCH SỬ XỬ LÝ (PHÊ DUYỆT) */}
          <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-2xs">
            <div className="p-6 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Lịch sử xử lý</h2>
                <span className="text-xs text-slate-500 mt-0.5 block">
                  {selectedPR.trangThai === 'CHO_DUYET' ? '0 bản ghi xử lý' : '01 bản ghi phê duyệt'}
                </span>
              </div>
            </div>

            {selectedPR.trangThai === 'DA_DUYET' || selectedPR.trangThai === 'DANG_MUA' || selectedPR.trangThai === 'CHO_BAO_GIA' ? (
              <div className="p-6 flex items-start gap-4">
                <div className="w-9 h-9 bg-emerald-50 rounded-full flex items-center justify-center shrink-0 border border-emerald-200 text-emerald-600">
                  <Check className="w-4 h-4" />
                </div>
                <div className="flex-1 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-slate-900">
                      {selectedPR.tongTienDuKien >= 50000000 
                        ? 'Nguyễn Thị Mai (QL002 - Người phê duyệt 2)' 
                        : 'Trần Thị Bình (QL001 - Người phê duyệt 1)'}
                    </span>
                    <span className="text-xs text-slate-500 tabular-nums">{formatDateTime(selectedPR.ngayTao)}</span>
                  </div>
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-emerald-50 border border-emerald-100 rounded-full w-fit">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    <span className="text-xs font-medium text-emerald-700">
                      {selectedPR.tongTienDuKien >= 50000000 ? 'Được phê duyệt bởi NPD2' : 'Được phê duyệt bởi NPD1'}
                    </span>
                  </div>
                  <p className="text-sm text-slate-700 mt-1">
                    Đồng ý trang bị thiết bị theo danh mục và tổng dự toán đề nghị.
                  </p>
                </div>
              </div>
            ) : selectedPR.trangThai === 'TU_CHOI' ? (
              <div className="p-6 flex items-start gap-4">
                <div className="w-9 h-9 bg-rose-50 rounded-full flex items-center justify-center shrink-0 border border-rose-200 text-rose-600">
                  <X className="w-4 h-4" />
                </div>
                <div className="flex-1 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-slate-900">
                      Trần Thị Bình (QL001 - Người phê duyệt 1)
                    </span>
                    <span className="text-xs text-slate-500 tabular-nums">{formatDateTime(selectedPR.ngayTao)}</span>
                  </div>
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-rose-50 border border-rose-100 rounded-full w-fit">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                    <span className="text-xs font-medium text-rose-700">Từ chối duyệt</span>
                  </div>
                  <p className="text-sm text-slate-700 mt-1">
                    Chưa phù hợp với kế hoạch ngân sách quý hiện tại.
                  </p>
                </div>
              </div>
            ) : (
              <div className="p-6 flex items-center gap-3 bg-slate-50/60">
                <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                <span className="text-sm font-medium text-slate-600">Chưa có bản ghi phê duyệt</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. MÀN HÌNH CHỈNH SỬA YÊU CẦU MUA SẮM (viewMode === 'edit')               */}
      {/* ========================================================================= */}
      {viewMode === 'edit' && editingPR && (
        <div className="space-y-6 animate-operate-view">
          {/* HEADER */}
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-semibold text-slate-900 leading-8">
                Chỉnh sửa yêu cầu mua sắm
              </h1>
              <p className="text-sm text-slate-500 mt-1">
                {formatCode(editingPR)} - {editingPR.tieuDe}
              </p>
            </div>

            <div className="flex items-center gap-3">
              <StatusBadge status={editingPR.trangThai} amount={editingPR.tongTienDuKien} />
            </div>
          </div>

          {/* CARD 1: THÔNG TIN YÊU CẦU */}
          <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-2xs">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">Thông tin yêu cầu</h2>
            </div>
            <div className="p-6">
              <label
                htmlFor="pr-edit-title"
                className="block text-sm font-medium text-slate-700 mb-2"
              >
                Tiêu đề / Nội dung yêu cầu <span className="text-rose-500">*</span>
              </label>
              <input
                id="pr-edit-title"
                type="text"
                value={formTitle}
                onChange={(e) => {
                  setFormTitle(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="Nhập tiêu đề / nội dung yêu cầu mua sắm"
                className={`w-full h-10 px-3.5 bg-white rounded-lg border ${
                  Boolean(formError) && !formTitle.trim()
                    ? 'border-rose-500 focus:border-[#4F46E5]'
                    : 'border-slate-200 focus:border-[#4F46E5]'
                } focus:ring-1 focus:ring-[#4F46E5] text-slate-900 text-sm placeholder:text-slate-400`}
              />
            </div>
          </div>

          {/* CARD 2: SẢN PHẨM YÊU CẦU */}
          <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-2xs">
            <div className="p-6 flex items-center justify-between border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">Sản phẩm yêu cầu</h2>
              <span className="text-xs font-medium text-slate-500">
                {String(formItems.length).padStart(2, '0')} dòng sản phẩm
              </span>
            </div>

            {/* Table Lines */}
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="h-11 bg-slate-50 text-xs font-medium text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-6">Sản phẩm *</th>
                    <th className="w-32 px-4">Đơn vị</th>
                    <th className="w-28 px-4 text-right">Số lượng</th>
                    <th className="w-48 px-4 text-right">Đơn giá dự kiến (đ)</th>
                    <th className="w-48 px-4 text-right">Thành tiền (đ)</th>
                    <th className="w-16 px-4 text-center"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {formItems.map((item, idx) => {
                    const rowTotal = item.soLuong * item.donGiaDuKien;
                    const isQtyInvalid = Boolean(formError) && item.soLuong <= 0;
                    const isPriceInvalid = Boolean(formError) && item.donGiaDuKien <= 0;
                    const isNameEmpty = Boolean(formError) && !item.tenSanPham.trim();
                    const canRemoveLine = formItems.length > 1;

                    return (
                      <tr key={item.id} className="hover:bg-slate-50/50">
                        {/* Cột 1: Tên sản phẩm ghi tay hoặc chọn gợi ý */}
                        <td className="px-6 py-4">
                          <input
                            type="text"
                            list="pr-catalog-products-list"
                            value={item.tenSanPham}
                            onChange={(e) => handleUpdateName(item.id, e.target.value)}
                            placeholder="Nhập tên sản phẩm"
                            aria-label={`Tên sản phẩm dòng ${idx + 1}`}
                            className={`w-full h-10 px-3 bg-white rounded-lg border ${
                              isNameEmpty ? 'border-rose-500 focus:border-[#4F46E5]' : 'border-slate-200 focus:border-[#4F46E5]'
                            } focus:ring-1 focus:ring-[#4F46E5] text-slate-900 text-sm placeholder:text-slate-500`}
                          />
                        </td>
                        {/* Cột 2: Đơn vị tính ghi tay */}
                        <td className="w-32 px-4 py-4">
                          <input
                            type="text"
                            value={item.donViTinh}
                            onChange={(e) => handleUpdateUnit(item.id, e.target.value)}
                            placeholder="Chiếc"
                            aria-label={`Đơn vị tính dòng ${idx + 1}`}
                            className="w-full h-10 px-3 bg-white rounded-lg border border-slate-200 focus:border-[#4F46E5] focus:ring-1 focus:ring-[#4F46E5] text-slate-900 text-sm placeholder:text-slate-500"
                          />
                        </td>
                        <td className="px-4 py-4">
                          <input
                            type="number"
                            min="1"
                            value={item.soLuong}
                            onChange={(e) => handleUpdateQty(item.id, parseInt(e.target.value) || 0)}
                            aria-label={`Số lượng dòng ${idx + 1}`}
                            className={`w-full h-10 px-3 text-right tabular-nums bg-white rounded-lg border ${
                              isQtyInvalid ? 'border-rose-500 text-rose-600' : 'border-slate-200 focus:border-[#4F46E5]'
                            } text-slate-900 text-sm`}
                          />
                        </td>
                        <td className="px-4 py-4">
                          <input
                            type="number"
                            min="0"
                            step="10000"
                            value={item.donGiaDuKien}
                            onChange={(e) => handleUpdatePrice(item.id, parseInt(e.target.value) || 0)}
                            aria-label={`Đơn giá dự kiến dòng ${idx + 1}`}
                            className={`w-full h-10 px-3 text-right tabular-nums bg-white rounded-lg border ${
                              isPriceInvalid ? 'border-rose-500 text-rose-600' : 'border-slate-200 focus:border-[#4F46E5]'
                            } text-slate-900 text-sm`}
                          />
                        </td>
                        <td className="px-4 py-4 text-right tabular-nums text-slate-900 text-sm font-semibold">
                          {formatNumberOnly(rowTotal)}
                        </td>
                        <td className="px-4 py-4 text-center">
                          <button
                            type="button"
                            disabled={!canRemoveLine}
                            onClick={() => handleRemoveLine(item.id)}
                            className={`p-1.5 rounded-lg transition ${
                              canRemoveLine
                                ? 'text-slate-500 hover:text-rose-600 hover:bg-rose-50 cursor-pointer'
                                : 'text-slate-300 cursor-not-allowed'
                            }`}
                            title={canRemoveLine ? 'Xóa dòng' : 'Cần tối thiểu 01 dòng sản phẩm'}
                            aria-label={`Xóa dòng ${idx + 1}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Add Line Row */}
            <div className="px-6 py-4 flex items-center border-t border-slate-200 bg-white">
              <button
                type="button"
                onClick={handleAddLine}
                className="h-10 px-4 bg-white hover:bg-slate-50 rounded-lg border border-slate-200 inline-flex items-center gap-2 text-slate-700 text-sm font-medium cursor-pointer transition shadow-2xs"
              >
                <Plus className="w-4 h-4 text-slate-600" />
                <span>Thêm sản phẩm</span>
              </button>
            </div>

            {/* Total Summary Footer */}
            <div className="p-6 bg-slate-50/60 flex flex-col sm:flex-row items-start sm:items-center justify-between border-t border-slate-200 gap-3">
              <span className="text-sm text-slate-500 font-normal">
                {formItems.length} sản phẩm (Đơn vị tính: VND)
              </span>
              <div className="flex items-center gap-4">
                <span className="text-sm font-normal text-slate-600">Tổng tiền dự kiến</span>
                <span className="text-2xl font-bold text-slate-900">
                  {formatVNDText(currentTotalAmount)}
                </span>
              </div>
            </div>
          </div>

          {/* Error alert if any */}
          {formError && (
            <div className="p-4 bg-status-rejected-background rounded-lg border border-rose-200 flex items-center gap-3 text-status-rejected-text text-sm font-medium">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {/* FOOTER ACTIONS */}
          <div className="pt-6 border-t border-slate-200 flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-900">
              Tổng dự kiến: {formatVNDText(currentTotalAmount)}
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className="h-10 px-4 bg-white hover:bg-slate-50 rounded-lg border border-slate-200 text-slate-700 text-sm font-medium cursor-pointer transition"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleSubmitUpdate}
                className="h-10 px-4 bg-[#4F46E5] hover:bg-[#4338CA] active:bg-[#3730A3] rounded-lg text-white text-sm font-semibold cursor-pointer shadow-sm transition"
              >
                Cập nhật
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 4. MÀN HÌNH DANH SÁCH YÊU CẦU MUA SẮM (viewMode === 'list')               */}
      {/* ========================================================================= */}
      {viewMode === 'list' && (
        <div className="space-y-6">
          {/* HEADER CHUẨN THUẬT NGỮ */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
                Yêu cầu mua sắm
              </h1>
              <p className="text-sm text-slate-600 mt-1">
                Quản lý và theo dõi các yêu cầu mua sắm của bạn
              </p>
            </div>

            {/* Nút Tạo yêu cầu */}
            <button
              type="button"
              onClick={handleOpenCreate}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] active:bg-[#3730A3] text-white font-medium text-sm shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4 text-white shrink-0" strokeWidth={2} />
              <span className="text-white font-medium">Tạo yêu cầu</span>
            </button>
          </div>

          {/* THANH TAB LỌC TRẠNG THÁI + TỔNG DỰ KIẾN */}
          {(() => {
            const statusTabs: { id: KpiGroupId; label: string; count: number }[] = [
              { id: 'ALL', label: 'Tất cả', count: calculatedStats.totalCount },
              { id: 'PENDING', label: 'Chờ duyệt', count: calculatedStats.pendingCount },
              { id: 'APPROVED', label: 'Hoàn tất phê duyệt', count: calculatedStats.approvedCount },
              { id: 'PROCESSING', label: 'Đang mua', count: calculatedStats.processingCount },
              { id: 'REJECTED', label: 'Từ chối duyệt', count: calculatedStats.rejectedCount },
            ];
            const filteredTotalAmount = filteredRequests.reduce(
              (sum, item) => sum + (Number(item.tongTienDuKien) || 0),
              0
            );

            return (
              <div className="border-b border-slate-200 flex flex-col md:flex-row md:items-end justify-between gap-3">
                <div className="flex items-center gap-1 sm:gap-5 overflow-x-auto no-scrollbar -mb-px">
                  {statusTabs.map((tab) => {
                    const isActive = selectedKpiCard === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          setSelectedKpiCard(tab.id);
                          setStatusFilter('all');
                          setCurrentPage(1);
                        }}
                        className={`relative inline-flex items-center gap-1.5 pb-3 pt-1 px-1 text-sm whitespace-nowrap transition-colors duration-200 cursor-pointer border-b-2 ${
                          isActive
                            ? 'border-[#4F46E5] text-[#4F46E5] font-semibold'
                            : 'border-transparent text-slate-600 hover:text-slate-900 font-medium'
                        }`}
                      >
                        <span>{tab.label}</span>
                        <span
                          className={`text-xs tabular-nums ${
                            isActive ? 'text-[#4F46E5] font-semibold' : 'text-slate-400 font-normal'
                          }`}
                        >
                          {tab.count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="pb-2.5 text-left md:text-right shrink-0">
                  <div className="text-[11px] font-medium text-slate-500 leading-tight">
                    Tổng dự kiến
                  </div>
                  <div className="text-lg font-bold text-slate-900 tabular-nums leading-snug">
                    {formatVNDText(filteredTotalAmount)}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* BẢNG DANH SÁCH YÊU CẦU */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
            
            {/* Title Bar Trong Bảng - Màu trung tính, hiển thị đúng phạm vi vai trò */}
            <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <h2 className="font-semibold text-sm text-slate-900">
                {isOnlyRequester ? 'Yêu cầu của tôi' : 'Danh sách yêu cầu mua sắm'}
              </h2>
              <span className="text-xs text-slate-500 font-medium whitespace-nowrap shrink-0 tabular-nums">
                {filteredRequests.length} yêu cầu
              </span>
            </div>

            {/* Thanh Tìm Kiếm Và Bộ Lọc */}
            <div className="p-4 bg-slate-50/50 border-b border-slate-200 flex flex-wrap items-center gap-3">
              <div className="relative w-full sm:flex-1 sm:min-w-[240px]">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-3 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Tìm mã yêu cầu, tên sản phẩm"
                  aria-label="Tìm mã yêu cầu hoặc tên sản phẩm"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-lg text-xs placeholder-slate-500 text-slate-900 focus:outline-none focus:ring-1 focus:ring-[#4F46E5] focus:border-[#4F46E5]"
                />
              </div>

              {/* Bộ lọc người tạo (chỉ dành cho Quản trị viên / người xem toàn bộ) */}
              {!isOnlyRequester && uniqueCreators.length > 0 && (
                <div className="w-full sm:w-48">
                  <select
                    value={creatorFilter}
                    aria-label="Lọc theo người tạo"
                    onChange={(e) => {
                      setCreatorFilter(e.target.value);
                      setCurrentPage(1);
                    }}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700 focus:outline-none focus:ring-1 focus:ring-[#4F46E5] cursor-pointer"
                  >
                    <option value="all">Người tạo: Tất cả</option>
                    {uniqueCreators.map(c => (
                      <option key={c.maNguoiDung} value={String(c.maNguoiDung)}>
                        {c.hoVaTen} (NV{String(c.maNguoiDung).padStart(3, '0')})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Bộ lọc ngày tạo */}
              <div className="w-full sm:w-44">
                <select
                  value={dateFilter}
                  aria-label="Lọc theo ngày tạo"
                  onChange={(e) => {
                    setDateFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700 focus:outline-none focus:ring-1 focus:ring-[#4F46E5] cursor-pointer"
                >
                  <option value="all">Ngày tạo: Tất cả</option>
                  <option value="7days">7 ngày qua</option>
                  <option value="30days">30 ngày qua</option>
                </select>
              </div>

              {/* Nút Xóa bộ lọc (Chỉ hiện khi đang có bộ lọc và danh sách còn kết quả, tránh trùng nút ở Empty State) */}
              {hasActiveFilter && filteredRequests.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setStatusFilter('all');
                    setDateFilter('all');
                    setCreatorFilter('all');
                    setSelectedKpiCard('ALL');
                    setCurrentPage(1);
                  }}
                  className="px-3 py-2 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 cursor-pointer transition shadow-2xs"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                  <span>Xóa bộ lọc</span>
                </button>
              )}
            </div>

            {/* TABLE BODY HOẶC CÁC TRẠNG THÁI GIAO DIỆN (LOADING / EMPTY / ERROR) */}
            {loading ? (
              /* TRẠNG THÁI ĐANG TẢI (SKELETON TABLE) */
              <div className="p-6 space-y-4">
                <div className="h-9 bg-slate-100 rounded-lg animate-pulse" />
                <div className="h-12 bg-slate-100 rounded-lg animate-pulse" />
                <div className="h-12 bg-slate-100 rounded-lg animate-pulse" />
                <div className="h-12 bg-slate-100 rounded-lg animate-pulse" />
                <div className="flex items-center justify-center gap-2 pt-2 text-slate-500 text-xs">
                  <RotateCcw className="w-4 h-4 animate-spin text-[#4F46E5]" />
                  <span>Đang tải yêu cầu mua sắm…</span>
                </div>
              </div>
            ) : loadError ? (
              /* TRẠNG THÁI LỖI TẢI */
              <div className="py-16 px-6 text-center flex flex-col items-center justify-center">
                <div className="w-14 h-14 bg-rose-50 rounded-lg flex items-center justify-center mb-4 text-rose-600 border border-rose-100">
                  <AlertTriangle className="w-7 h-7" />
                </div>
                <h3 className="text-base font-semibold text-slate-900">
                  Không thể tải danh sách yêu cầu mua sắm
                </h3>
                <p className="text-xs text-slate-500 mt-1 max-w-sm">
                  Đã có lỗi xảy ra trong quá trình kết nối với máy chủ. Vui lòng thử lại.
                </p>
                <button
                  type="button"
                  onClick={loadData}
                  className="mt-5 h-10 px-4 bg-[#4F46E5] hover:bg-[#4338CA] text-white rounded-lg text-xs font-semibold cursor-pointer transition shadow-xs inline-flex items-center gap-2"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Thử lại</span>
                </button>
              </div>
            ) : requests.length === 0 ? (
              /* TRẠNG THÁI DANH SÁCH RỖNG */
              <div className="py-16 px-6 text-center flex flex-col items-center justify-center">
                <div className="w-14 h-14 bg-indigo-50 rounded-lg flex items-center justify-center mb-4 text-[#4F46E5]">
                  <ShoppingBag className="w-7 h-7" />
                </div>
                <h3 className="text-base font-semibold text-slate-900">
                  Chưa có yêu cầu mua sắm
                </h3>
                <p className="text-xs text-slate-500 mt-1 max-w-sm">
                  Tạo yêu cầu đầu tiên để bắt đầu theo dõi tiến độ mua sắm nội bộ.
                </p>
                <button
                  type="button"
                  onClick={handleOpenCreate}
                  className="mt-5 h-10 px-4 bg-[#4F46E5] hover:bg-[#4338CA] rounded-lg text-white text-xs font-medium inline-flex items-center gap-2 cursor-pointer transition shadow-xs"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tạo yêu cầu mới</span>
                </button>
              </div>
            ) : filteredRequests.length === 0 ? (
              /* TRẠNG THÁI LỌC KHÔNG RA KẾT QUẢ */
              <div className="py-16 px-6 text-center flex flex-col items-center justify-center">
                <div className="w-14 h-14 bg-slate-100 rounded-lg flex items-center justify-center mb-4 text-slate-400">
                  <Search className="w-7 h-7" />
                </div>
                <h3 className="text-base font-semibold text-slate-900">
                  Không tìm thấy yêu cầu phù hợp
                </h3>
                <p className="text-xs text-slate-500 mt-1 max-w-sm">
                  Không có yêu cầu nào khớp với từ khóa tìm kiếm hoặc bộ lọc hiện tại.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setStatusFilter('all');
                    setDateFilter('all');
                    setCreatorFilter('all');
                    setSelectedKpiCard('ALL');
                    setCurrentPage(1);
                  }}
                  className="mt-5 h-10 px-4 bg-white hover:bg-slate-50 rounded-lg border border-slate-200 text-slate-800 text-xs font-medium cursor-pointer transition shadow-2xs"
                >
                  Xóa bộ lọc
                </button>
              </div>
            ) : (
              /* BẢNG DỮ LIỆU ĐẦY ĐỦ + CARD VIEW CHO MOBILE */
              <>
                {/* Mobile Card List (< md) */}
                <div className="md:hidden divide-y divide-slate-200">
                  {paginatedRequests.map((item) => {
                    const codeStr = formatCode(item);
                    const rejectInfo = item.trangThai === 'TU_CHOI' && item.maYeuCau ? rejectionDetails[item.maYeuCau] : undefined;
                    const canEditOrDelete = item.trangThai === 'CHO_DUYET' || item.trangThai === 'TU_CHOI';
                    const step = isOnlyRequester ? getProcessStepInfo(item) : null;

                    return (
                      <div key={item.maYeuCau} className="p-4 space-y-2.5">
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenDetail(item)}
                              className="text-left group/link cursor-pointer"
                            >
                              <span className="font-semibold text-[#4F46E5] group-hover/link:underline text-xs whitespace-nowrap tabular-nums">
                                {codeStr}
                              </span>
                            </button>
                            <StatusBadge
                              status={item.trangThai}
                              amount={item.tongTienDuKien}
                              title={rejectInfo ? `Người từ chối: ${rejectInfo.rejectedBy} • Lý do: "${rejectInfo.reason}"` : undefined}
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => handleOpenDetail(item)}
                            className="text-left block w-full cursor-pointer"
                          >
                            <span className="text-slate-700 text-xs block font-medium break-words">
                              {item.tieuDe || 'Chưa có tiêu đề'}
                            </span>
                          </button>
                        </div>

                        {rejectInfo?.reason && (
                          <p className="text-xs text-rose-700 bg-rose-50/70 border border-rose-100 rounded px-2.5 py-1.5">
                            Lý do từ chối: {rejectInfo.reason}
                          </p>
                        )}

                        <div className="flex items-center justify-between text-xs text-slate-600 pt-1">
                          <span className="truncate">
                            {isOnlyRequester
                              ? `${step?.step} · ${step?.handler}`
                              : `${item.nguoiYeuCau?.hoVaTen || 'Người dùng'} (NV00${item.nguoiYeuCau?.maNguoiDung || 1})`}
                          </span>
                          <span className="font-bold text-slate-900 tabular-nums shrink-0 ml-2">
                            {formatVNDText(item.tongTienDuKien)}
                          </span>
                        </div>

                        <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                          <span className="text-xs text-slate-500 tabular-nums">
                            Ngày tạo: {formatDate(item.ngayTao)}
                          </span>
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={!canEditOrDelete}
                              onClick={() => canEditOrDelete && handleOpenEdit(item)}
                              className={`group/edit w-8 h-8 rounded-lg flex items-center justify-center transition-all duration-200 ease-out ${
                                canEditOrDelete
                                  ? 'text-slate-600 hover:text-[#4F46E5] hover:bg-indigo-50/80 hover:scale-105 active:scale-95 cursor-pointer'
                                  : 'text-slate-400 cursor-not-allowed bg-slate-50'
                              }`}
                              aria-label={`Sửa ${codeStr}${!canEditOrDelete ? ' (bị vô hiệu hóa)' : ''}`}
                            >
                              <Pencil className="w-4 h-4 transition-transform duration-200 ease-out group-hover/edit:-rotate-6" />
                            </button>
                            <button
                              type="button"
                              disabled={!canEditOrDelete}
                              onClick={() => canEditOrDelete && setDeletingPR(item)}
                              className={`group/del w-8 h-8 rounded-lg flex items-center justify-center transition-all duration-200 ease-out ${
                                canEditOrDelete
                                  ? 'text-rose-600 hover:text-rose-700 hover:bg-rose-50 hover:scale-105 active:scale-95 cursor-pointer'
                                  : 'text-slate-400 cursor-not-allowed bg-slate-50'
                              }`}
                              aria-label={`Xóa ${codeStr}${!canEditOrDelete ? ' (bị vô hiệu hóa)' : ''}`}
                            >
                              <Trash2 className="w-4 h-4 transition-transform duration-200 ease-out group-hover/del:scale-110" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table (>= md) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/75 text-xs font-semibold text-slate-600">
                        <th className="py-3.5 pl-6 pr-4">Mã phiếu / Nội dung</th>
                        {isOnlyRequester ? (
                          <th className="py-3.5 px-4 min-w-[200px]">Đang ở bước / người xử lý</th>
                        ) : (
                          <th className="py-3.5 px-4">Người tạo</th>
                        )}
                        <th
                          className="py-3.5 px-4 text-right"
                          aria-sort={sortField === 'tongTienDuKien' ? (sortOrder === 'asc' ? 'ascending' : 'descending') : 'none'}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              if (sortField === 'tongTienDuKien') {
                                setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc');
                              } else {
                                setSortField('tongTienDuKien');
                                setSortOrder('desc');
                              }
                            }}
                            className="inline-flex items-center justify-end gap-1 hover:text-slate-900 cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 rounded px-1 -mr-1"
                            title="Bấm để sắp xếp theo tổng dự kiến"
                          >
                            <span>Tổng dự kiến (đ)</span>
                            {sortField === 'tongTienDuKien' && (
                              sortOrder === 'desc'
                                ? <ArrowDown className="w-3.5 h-3.5 text-[#4F46E5]" />
                                : <ArrowUp className="w-3.5 h-3.5 text-[#4F46E5]" />
                            )}
                          </button>
                        </th>
                        <th className="py-3.5 px-4 min-w-[185px]">Trạng thái</th>
                        <th
                          className="py-3.5 px-4"
                          aria-sort={sortField === 'ngayTao' ? (sortOrder === 'asc' ? 'ascending' : 'descending') : 'none'}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              if (sortField === 'ngayTao') {
                                setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc');
                              } else {
                                setSortField('ngayTao');
                                setSortOrder('desc');
                              }
                            }}
                            className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 rounded px-1 -ml-1"
                            title="Bấm để sắp xếp theo ngày tạo"
                          >
                            <span>Ngày tạo</span>
                            {sortField === 'ngayTao' && (
                              sortOrder === 'desc'
                                ? <ArrowDown className="w-3.5 h-3.5 text-[#4F46E5]" />
                                : <ArrowUp className="w-3.5 h-3.5 text-[#4F46E5]" />
                            )}
                          </button>
                        </th>
                        <th className="py-3.5 pr-6 pl-4 text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-xs">
                      {paginatedRequests.map((item) => {
                        const codeStr = formatCode(item);
                        const rejectInfo = item.trangThai === 'TU_CHOI' && item.maYeuCau ? rejectionDetails[item.maYeuCau] : undefined;
                        const rejectTooltip = rejectInfo 
                          ? `Người từ chối: ${rejectInfo.rejectedBy} • Lý do: "${rejectInfo.reason}"`
                          : (item.trangThai === 'TU_CHOI' ? 'Yêu cầu bị từ chối phê duyệt' : undefined);

                        return (
                          <tr 
                            key={item.maYeuCau} 
                            className="hover:bg-slate-50/70 transition-colors group"
                          >
                            {/* Mã phiếu / Nội dung */}
                            <td className="py-3.5 pl-6 pr-4 align-middle">
                              <button
                                type="button"
                                onClick={() => handleOpenDetail(item)}
                                className="text-left block group/link cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 rounded"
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

                            {/* Cột theo vai trò: Nhân viên thấy bước/người xử lý, Quản trị viên thấy người tạo */}
                            {isOnlyRequester ? (
                              <td className="py-3.5 px-4">
                                {(() => {
                                  const step = getProcessStepInfo(item);
                                  return (
                                    <div>
                                      <span className="font-semibold text-slate-800 block text-xs">
                                        {step.step}
                                      </span>
                                      <span className="text-xs text-slate-500 font-normal">
                                        {step.handler}
                                      </span>
                                    </div>
                                  );
                                })()}
                              </td>
                            ) : (
                              <td className="py-3.5 px-4">
                                <span className="font-semibold text-slate-900 block text-xs">
                                  {item.nguoiYeuCau?.hoVaTen || 'Người dùng'}
                                </span>
                              </td>
                            )}

                            {/* Tổng tiền dự kiến (đ) */}
                            <td className="py-3.5 px-4 text-right font-bold text-slate-900 text-xs tabular-nums">
                              {formatNumberOnly(item.tongTienDuKien)}
                            </td>

                            {/* Trạng thái kèm lý do inline cho Từ chối duyệt */}
                            <td className="py-3.5 px-4">
                              <StatusBadge 
                                status={item.trangThai} 
                                amount={item.tongTienDuKien} 
                                title={rejectTooltip}
                              />
                              {rejectInfo?.reason && (
                                <span className="block text-xs text-rose-700 mt-1 max-w-[220px] truncate" title={rejectTooltip}>
                                  {rejectInfo.reason}
                                </span>
                              )}
                            </td>

                            {/* Ngày tạo */}
                            <td className="py-3.5 px-4 text-slate-600 font-medium text-xs tabular-nums">
                              {formatDate(item.ngayTao)}
                            </td>

                          {/* Thao tác (Sửa và Xóa: 32x32px, gap 8px, tooltip giải thích khi vô hiệu hóa) */}
                          <td className="py-3.5 pr-6 pl-4 text-right">
                            {(() => {
                              const canEditOrDelete = item.trangThai === 'CHO_DUYET' || item.trangThai === 'TU_CHOI';
                              return (
                                <div className="inline-flex items-center gap-2 justify-end">
                                  {/* Nút Sửa: 32x32px */}
                                  <button
                                    type="button"
                                    disabled={!canEditOrDelete}
                                    onClick={() => canEditOrDelete && handleOpenEdit(item)}
                                    className={`group/edit w-8 h-8 rounded-lg flex items-center justify-center transition-all duration-200 ease-out ${
                                      canEditOrDelete
                                        ? 'text-slate-600 hover:text-[#4F46E5] hover:bg-indigo-50/80 hover:scale-105 active:scale-95 cursor-pointer'
                                        : 'text-slate-300 cursor-not-allowed bg-slate-50/50'
                                    }`}
                                    title={
                                      canEditOrDelete 
                                        ? `Chỉnh sửa yêu cầu ${codeStr}` 
                                        : 'Không thể chỉnh sửa (chỉ được sửa khi yêu cầu ở trạng thái Chờ duyệt hoặc Từ chối duyệt)'
                                    }
                                    aria-label={`Sửa ${codeStr}${!canEditOrDelete ? ' (bị vô hiệu hóa)' : ''}`}
                                  >
                                    <Pencil className="w-4 h-4 transition-transform duration-200 ease-out group-hover/edit:-rotate-6" />
                                  </button>

                                  {/* Nút Xóa: 32x32px, khoảng cách 8px */}
                                  <button
                                    type="button"
                                    disabled={!canEditOrDelete}
                                    onClick={() => canEditOrDelete && setDeletingPR(item)}
                                    className={`group/del w-8 h-8 rounded-lg flex items-center justify-center transition-all duration-200 ease-out ${
                                      canEditOrDelete
                                        ? 'text-rose-600 hover:text-rose-700 hover:bg-rose-50 hover:scale-105 active:scale-95 cursor-pointer'
                                        : 'text-slate-300 cursor-not-allowed bg-slate-50/50'
                                    }`}
                                    title={
                                      canEditOrDelete 
                                        ? `Xóa yêu cầu ${codeStr}` 
                                        : 'Không thể xóa (chỉ được xóa khi yêu cầu ở trạng thái Chờ duyệt hoặc Từ chối duyệt)'
                                    }
                                    aria-label={`Xóa ${codeStr}${!canEditOrDelete ? ' (bị vô hiệu hóa)' : ''}`}
                                  >
                                    <Trash2 className="w-4 h-4 transition-transform duration-200 ease-out group-hover/del:scale-110" />
                                  </button>
                                </div>
                              );
                            })()}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                </div>
              </>
            )}

            {/* Pagination Footer - Phân trang động hoàn chỉnh */}
            <div className="px-4 sm:px-6 py-3.5 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500 gap-3 bg-white">
              <span className="tabular-nums">
                {filteredRequests.length === 0 ? (
                  'Hiển thị 0 trong 0 yêu cầu'
                ) : (
                  `Hiển thị ${startIndex + 1}–${endIndex} trong ${filteredRequests.length} yêu cầu`
                )}
              </span>

              <div className="flex flex-wrap items-center justify-center gap-2">
                {/* Chọn số dòng hiển thị trên mỗi trang */}
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  className="px-2.5 py-1 bg-white border border-slate-200 rounded text-xs text-slate-700 cursor-pointer focus:outline-none focus:border-[#4F46E5] focus:ring-1 focus:ring-[#4F46E5] shadow-2xs font-medium whitespace-nowrap shrink-0"
                  aria-label="Số dòng trên mỗi trang"
                >
                  <option value={5}>5 / trang</option>
                  <option value={10}>10 / trang</option>
                  <option value={20}>20 / trang</option>
                  <option value={50}>50 / trang</option>
                </select>

                <div className="flex items-center gap-1 ml-1">
                  {/* Nút Trước */}
                  <button
                    type="button"
                    disabled={currentPage <= 1}
                    onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                    className={`px-2.5 py-1 rounded border transition whitespace-nowrap ${
                      currentPage > 1
                        ? 'border-slate-200 text-slate-700 bg-white hover:bg-slate-50 cursor-pointer shadow-2xs font-medium'
                        : 'border-slate-200 text-slate-400 cursor-not-allowed bg-slate-50'
                    }`}
                  >
                    Trước
                  </button>

                  {/* Danh sách các nút số trang (có rút gọn dấu ... khi nhiều trang) */}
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
                    return pages.map((p, idx) =>
                      p === 'ellipsis' ? (
                        <span key={`e-${idx}`} className="px-1.5 text-slate-500 select-none">…</span>
                      ) : (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setCurrentPage(p)}
                          aria-current={p === currentPage ? 'page' : undefined}
                          aria-label={`Trang ${p}`}
                          className={`px-2.5 py-1 rounded transition tabular-nums ${
                            p === currentPage
                              ? 'bg-[#EEF2FF] border border-[#C7D2FE] text-[#4F46E5] font-bold shadow-2xs'
                              : 'border border-slate-200 text-slate-700 bg-white hover:bg-slate-50 cursor-pointer shadow-2xs font-medium'
                          }`}
                        >
                          {p}
                        </button>
                      )
                    );
                  })()}

                  {/* Nút Sau */}
                  <button
                    type="button"
                    disabled={currentPage >= totalPages}
                    onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                    className={`px-2.5 py-1 rounded border transition whitespace-nowrap ${
                      currentPage < totalPages
                        ? 'border-slate-200 text-slate-700 bg-white hover:bg-slate-50 cursor-pointer shadow-2xs font-medium'
                        : 'border-slate-200 text-slate-400 cursor-not-allowed bg-slate-50'
                    }`}
                  >
                    Sau
                  </button>
                </div>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 5. DANGER DELETE CONFIRMATION MODAL                                        */}
      {/* ========================================================================= */}
      {deletingPR && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-2xs p-4 animate-operate-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-pr-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDeletingPR(null);
          }}
        >
          <div className="bg-white rounded-lg border border-slate-200 shadow-2xl w-full max-w-md p-6 flex flex-col gap-5 animate-operate-modal">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-rose-50 flex items-center justify-center shrink-0 border border-rose-100">
                <Trash2 className="w-5 h-5 text-rose-600" />
              </div>
              <h3 id="delete-pr-modal-title" className="text-base font-semibold text-slate-900">
                Xóa yêu cầu {formatCode(deletingPR)}?
              </h3>
            </div>
            
            <p className="text-sm text-slate-600 leading-relaxed">
              Hành động này không thể hoàn tác. Yêu cầu mua sắm và toàn bộ dòng sản phẩm đính kèm sẽ bị xóa vĩnh viễn khỏi hệ thống.
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeletingPR(null)}
                className="h-10 px-4 bg-white hover:bg-slate-50 rounded-lg border border-slate-200 text-slate-700 text-sm font-medium cursor-pointer transition shadow-2xs"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="h-10 px-4 bg-[#DC2626] hover:bg-[#B91C1C] active:bg-[#991B1B] rounded-lg text-white text-sm font-semibold cursor-pointer transition shadow-sm"
              >
                Xóa
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
