import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { 
  Award, Star, Search, Plus, X, CheckCircle2, AlertTriangle, 
  Building2, TrendingUp, History, ShieldCheck, ThumbsUp, DollarSign, Clock,
  ArrowUpRight, PlusCircle
} from 'lucide-react';
import api from '../services/api';
import { NhaCungCap } from '../types';
import { useAuth } from '../context/AuthContext';

interface RankingItem {
  maNhaCungCap: number;
  tenNhaCungCap: string;
  maSoThue: string;
  diemChatLuong: number;
  diemGiaCa: number;
  diemTienDo: number;
  tongDiem: number;
  soLanDanhGia: number;
  soLanBaoGia: number;
  thuHang: number;
}

interface ScoreHistoryItem {
  maDanhGia: number;
  diemChatLuong: number;
  diemGiaCa: number;
  diemTienDo: number;
  tongDiem: number;
  ngayDanhGia: string;
}

interface SupplierRankingsPageProps {
  onBreadcrumbChange?: (sub?: string, show?: boolean) => void;
}

type SortField = 'thuHang' | 'tenNhaCungCap' | 'diemChatLuong' | 'diemGiaCa' | 'diemTienDo' | 'tongDiem' | 'soLanDanhGia';

// Helper xác định màu sắc theo thang điểm 10 chuẩn thiết kế
const getScoreTheme = (score: number) => {
  if (score >= 8.5) {
    return {
      text: 'text-emerald-600',
      bar: 'bg-emerald-600',
      accent: 'accent-emerald-600',
      hex: '#059669',
      badgeBg: 'bg-emerald-50/90',
      badgeBorder: 'border-emerald-200',
      badgeText: 'text-emerald-950',
      starFill: 'fill-emerald-400 text-emerald-500',
      scoreText: 'text-emerald-600',
      label: 'Xuất sắc'
    };
  }
  if (score >= 7.0) {
    return {
      text: 'text-indigo-600',
      bar: 'bg-indigo-600',
      accent: 'accent-indigo-600',
      hex: '#4f46e5',
      badgeBg: 'bg-indigo-50/90',
      badgeBorder: 'border-indigo-200',
      badgeText: 'text-indigo-950',
      starFill: 'fill-indigo-400 text-indigo-500',
      scoreText: 'text-indigo-600',
      label: 'Khá / Tốt'
    };
  }
  if (score >= 5.0) {
    return {
      text: 'text-amber-600',
      bar: 'bg-amber-500',
      accent: 'accent-amber-500',
      hex: '#d97706',
      badgeBg: 'bg-amber-50/90',
      badgeBorder: 'border-amber-200',
      badgeText: 'text-amber-950',
      starFill: 'fill-amber-400 text-amber-500',
      scoreText: 'text-amber-600',
      label: 'Trung bình'
    };
  }
  return {
    text: 'text-rose-600',
    bar: 'bg-rose-500',
    accent: 'accent-rose-500',
    hex: '#e11d48',
    badgeBg: 'bg-rose-50/90',
    badgeBorder: 'border-rose-200',
    badgeText: 'text-rose-950',
    starFill: 'fill-rose-400 text-rose-500',
    scoreText: 'text-rose-600',
    label: 'Cần cải thiện'
  };
};

// Helper xác định nhãn xếp loại theo thang điểm 10 (Xuất sắc, Đạt chuẩn, Trung bình...)
const getScoreTierLabel = (score: number, isUnrated: boolean) => {
  if (isUnrated || score === 0) {
    return {
      label: 'Chưa xếp hạng',
      text: 'text-slate-400 font-medium'
    };
  }
  if (score >= 8.5) {
    return {
      label: 'Xuất sắc',
      text: 'text-emerald-600 font-semibold'
    };
  }
  if (score >= 7.0) {
    return {
      label: 'Đạt chuẩn',
      text: 'text-indigo-600 font-semibold'
    };
  }
  if (score >= 5.0) {
    return {
      label: 'Trung bình',
      text: 'text-amber-600 font-semibold'
    };
  }
  return {
    label: 'Cần cải thiện',
    text: 'text-rose-600 font-semibold'
  };
};

// Helper ánh xạ nhóm ngành hàng nhà cung cấp để hiển thị subtitle
const getSupplierCategory = (name: string, mst?: string) => {
  const n = (name || '').toLowerCase();
  if (n.includes('phúc anh') || n.includes('tin học') || n.includes('an phát') || n.includes('smart') || n.includes('vi tính')) {
    return 'Thiết bị CNTT';
  }
  if (n.includes('thiên long') || n.includes('hồng hà') || n.includes('văn phòng phẩm') || n.includes('vpp')) {
    return 'Văn phòng phẩm';
  }
  if (n.includes('giải pháp') || n.includes('công nghệ') || n.includes('phần mềm') || n.includes('cmc') || n.includes('fpt')) {
    return 'Hạ tầng & Phần mềm';
  }
  if (n.includes('nội thất') || n.includes('bàn') || n.includes('ghế')) {
    return 'Nội thất văn phòng';
  }
  return 'Thương mại & Dịch vụ';
};

// Component hàng tiến độ ngang cho thẻ Podium (Chất lượng, Giá cả, Tiến độ)
const HorizontalScoreRow: React.FC<{ label: string; score: number; isUnrated?: boolean }> = ({ label, score, isUnrated }) => {
  const num = Number(score) || 0;
  const theme = getScoreTheme(num);
  const pct = Math.min(100, Math.max(0, (num / 10) * 100));

  return (
    <div className="flex items-center justify-between gap-3 text-xs">
      <span className="text-slate-500 font-medium w-16 shrink-0">{label}</span>
      <div className="flex-1 h-1 bg-slate-100 rounded-full overflow-hidden">
        <div 
          className={`h-full rounded-full transition-all duration-300 ${isUnrated ? 'bg-slate-200' : theme.bar}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className={`font-mono text-xs font-semibold tabular-nums w-7 text-right shrink-0 ${isUnrated ? 'text-slate-400' : 'text-slate-800'}`}>
        {num.toFixed(1)}
      </span>
    </div>
  );
};

// Component thanh tiến độ chỉ số điểm (Chất lượng, Giá cả, Tiến độ) cho bảng xếp hạng
const ScoreProgressBar: React.FC<{ value: number; isUnrated?: boolean }> = ({ value, isUnrated }) => {
  const num = Number(value) || 0;
  const theme = getScoreTheme(num);
  const pct = Math.min(100, Math.max(0, (num / 10) * 100));

  return (
    <div className="flex flex-col items-end gap-1 w-20 mx-auto">
      <span className={`font-mono text-xs font-semibold tabular-nums leading-none ${isUnrated ? 'text-slate-400' : 'text-slate-800'}`}>
        {num.toFixed(1)}
      </span>
      <div className="w-full h-1 bg-slate-100 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 ${isUnrated ? 'bg-slate-200' : theme.bar}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
};

export const SupplierRankingsPage: React.FC<SupplierRankingsPageProps> = ({ onBreadcrumbChange }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { currentUser } = useAuth();

  const [rankings, setRankings] = useState<RankingItem[]>([]);
  const [suppliers, setSuppliers] = useState<NhaCungCap[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [search, setSearch] = useState<string>('');

  // Sorting
  const [sortField, setSortField] = useState<SortField>('tongDiem');
  const [sortAsc, setSortAsc] = useState<boolean>(false);

  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(null);

  // Rating Modal
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [selectedSupplierId, setSelectedSupplierId] = useState<number | ''>('');
  const [scoreQuality, setScoreQuality] = useState<number>(8.5);
  const [scorePrice, setScorePrice] = useState<number>(8.0);
  const [scoreDelivery, setScoreDelivery] = useState<number>(9.0);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);

  // History Drawer/Modal
  const [historySupplier, setHistorySupplier] = useState<RankingItem | null>(null);
  const [historyList, setHistoryList] = useState<ScoreHistoryItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState<boolean>(false);

  const [banner, setBanner] = useState<{ type: 'success' | 'error'; title: string; desc?: string } | null>(null);

  const canRate = useMemo(() => {
    return currentUser?.vaiTros?.some(v => 
      v.maVaiTro === 'NHAN_VIEN_MUA_HANG' || v.maVaiTro === 'ADMIN' || v.maVaiTro === 'TRUONG_PHONG'
    );
  }, [currentUser]);

  useEffect(() => {
    if (onBreadcrumbChange) {
      onBreadcrumbChange('Đánh giá & Xếp hạng nhà cung cấp', false);
    }
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [rankRes, suppRes] = await Promise.all([
        api.get<RankingItem[]>('/danh-gia/xep-hang'),
        api.get<NhaCungCap[]>('/nha-cung-cap')
      ]);
      setRankings(rankRes.data);
      setSuppliers(suppRes.data);

      // Check query param (only open once and clear query params so reloadData doesn't re-open)
      const suppParam = searchParams.get('supplierId');
      const orderParam = searchParams.get('orderId');
      if (suppParam) {
        setSelectedSupplierId(Number(suppParam));
        setSelectedOrderId(orderParam ? Number(orderParam) : null);
        setIsModalOpen(true);
        setSearchParams({}, { replace: true });
      }
    } catch (err: any) {
      console.error(err);
      showBanner('error', 'Lỗi tải bảng xếp hạng nhà cung cấp', err.message);
    } finally {
      setLoading(false);
    }
  };

  const showBanner = (type: 'success' | 'error', title: string, desc?: string) => {
    setBanner({ type, title, desc });
    setTimeout(() => setBanner(null), 4500);
  };

  const filteredRankings = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rankings;
    return rankings.filter(r => 
      r.tenNhaCungCap.toLowerCase().includes(q) ||
      r.maSoThue.toLowerCase().includes(q)
    );
  }, [rankings, search]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(field === 'thuHang' || field === 'tenNhaCungCap');
    }
  };

  const sortedRankings = useMemo(() => {
    const list = [...filteredRankings];
    list.sort((a, b) => {
      let aVal = a[sortField];
      let bVal = b[sortField];
      if (typeof aVal === 'string') {
        return sortAsc
          ? (aVal as string).localeCompare(bVal as string)
          : (bVal as string).localeCompare(aVal as string);
      }
      return sortAsc ? (Number(aVal) - Number(bVal)) : (Number(bVal) - Number(aVal));
    });
    return list;
  }, [filteredRankings, sortField, sortAsc]);

  const liveAvg = useMemo(() => {
    return ((scoreQuality + scorePrice + scoreDelivery) / 3).toFixed(2);
  }, [scoreQuality, scorePrice, scoreDelivery]);

  const handleOpenRate = (supplierId?: number) => {
    if (supplierId) {
      setSelectedSupplierId(supplierId);
    } else {
      setSelectedSupplierId(suppliers[0]?.maNhaCungCap || '');
    }
    setScoreQuality(8.5);
    setScorePrice(8.0);
    setScoreDelivery(9.0);
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleSubmitScore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!selectedSupplierId) {
      setFormError('Vui lòng chọn nhà cung cấp để đánh giá.');
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      await api.post('/danh-gia', {
        maNhaCungCap: selectedSupplierId,
        maDonHang: selectedOrderId ?? undefined,
        diemChatLuong: scoreQuality,
        diemGiaCa: scorePrice,
        diemTienDo: scoreDelivery
      });
      showBanner('success', 'Ghi nhận đánh giá thành công', 'Điểm trung bình và thứ hạng của nhà cung cấp đã được cập nhật.');
      setSelectedOrderId(null);
      setIsModalOpen(false);
      loadData();
    } catch (err: any) {
      console.error(err);
      setFormError(err.response?.data || 'Không thể lưu đánh giá.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleViewHistory = async (item: RankingItem) => {
    setHistorySupplier(item);
    setLoadingHistory(true);
    try {
      const res = await api.get<ScoreHistoryItem[]>(`/danh-gia/nha-cung-cap/${item.maNhaCungCap}`);
      setHistoryList(res.data);
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoadingHistory(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Toast Banner */}
      {banner && (
        <div className={`p-4 rounded-xl border flex items-center justify-between shadow-xs ${
          banner.type === 'success' ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-rose-50 border-rose-200 text-rose-900'
        }`}>
          <div className="flex items-center gap-3">
            {banner.type === 'success' ? <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" /> : <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />}
            <div>
              <div className="font-semibold text-sm">{banner.title}</div>
              {banner.desc && <div className="text-xs opacity-90 mt-0.5">{banner.desc}</div>}
            </div>
          </div>
          <button onClick={() => setBanner(null)} className="p-1 hover:bg-black/5 rounded cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Đánh giá & Xếp hạng Nhà cung cấp</h1>
          <p className="text-sm text-slate-500 mt-1">
            Theo dõi năng lực đối tác dựa trên 3 tiêu chí: Chất lượng sản phẩm, Độ cạnh tranh về giá và Tiến độ giao hàng.
          </p>
        </div>
        {canRate && (
          <button
            onClick={() => handleOpenRate()}
            className="h-10 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-lg inline-flex items-center gap-2 shadow-xs transition cursor-pointer self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Chấm điểm nhà cung cấp</span>
          </button>
        )}
      </div>

      {/* Top 3 Podium Cards - Bám sát 100% wireframe */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {rankings.slice(0, 3).map((top, idx) => {
          const topNum = Number(top.tongDiem) || 0;
          const isUnrated = top.soLanDanhGia === 0;
          const tier = getScoreTierLabel(topNum, isUnrated);
          const categoryName = getSupplierCategory(top.tenNhaCungCap, top.maSoThue);

          return (
            <div 
              key={top.maNhaCungCap}
              className={`bg-white rounded-2xl p-5 shadow-2xs relative flex flex-col justify-between transition hover:shadow-xs ${
                idx === 0 
                  ? 'border-2 border-indigo-400 ring-4 ring-indigo-50/50' 
                  : 'border border-slate-200'
              }`}
            >
              <div>
                {/* Header row: Hạng 01 · Xuất sắc            8.6 /10 */}
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-1.5 text-xs">
                    <span className={idx === 0 ? 'text-indigo-600 font-bold' : 'text-slate-700 font-bold'}>
                      Hạng {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span className="text-slate-300">·</span>
                    <span className={tier.text}>
                      {tier.label}
                    </span>
                  </div>

                  <div className="flex items-baseline">
                    <span className="text-2xl font-bold font-mono text-slate-900 tracking-tight">
                      {topNum.toFixed(1)}
                    </span>
                    <span className="text-xs text-slate-400 font-mono ml-0.5">
                      /10
                    </span>
                  </div>
                </div>

                {/* Company title and MST */}
                <div className="pt-3 min-h-[4.5rem]">
                  <h3 
                    className="text-base font-bold text-slate-900 line-clamp-2 leading-snug" 
                    title={top.tenNhaCungCap}
                  >
                    {top.tenNhaCungCap}
                  </h3>
                  <div className="text-xs text-slate-400 font-medium mt-1 flex items-center gap-1.5">
                    <span className="truncate">{categoryName}</span>
                  </div>
                </div>

                {/* 3 Progress Bars: Chất lượng, Giá cả, Tiến độ */}
                <div className="space-y-2.5 pt-4">
                  <HorizontalScoreRow label="Chất lượng" score={top.diemChatLuong} isUnrated={isUnrated} />
                  <HorizontalScoreRow label="Giá cả" score={top.diemGiaCa} isUnrated={isUnrated} />
                  <HorizontalScoreRow label="Tiến độ" score={top.diemTienDo} isUnrated={isUnrated} />
                </div>
              </div>

              {/* Card Footer: [x] lượt nghiệm thu           Xem lịch sử ↗ */}
              <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 font-medium">
                <span>{top.soLanDanhGia} lượt nghiệm thu</span>
                <button
                  onClick={() => handleViewHistory(top)}
                  className="text-indigo-600 hover:text-indigo-700 font-medium cursor-pointer inline-flex items-center gap-1 transition"
                >
                  <span>Xem lịch sử</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Full Leaderboard Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        {/* Search */}
        <div className="p-4 border-b border-slate-200 bg-slate-50/50 flex items-center justify-between">
          <div className="relative w-full max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Tìm nhà cung cấp theo tên, mã số thuế..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition"
            />
          </div>
          <div className="text-xs text-slate-500 font-medium">
            Xếp hạng {filteredRankings.length} nhà cung cấp
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-500 font-medium text-xs border-b border-slate-200">
              <tr>
                <th 
                  onClick={() => handleSort('thuHang')}
                  className="py-3 px-4 w-16 text-center cursor-pointer select-none hover:text-slate-900 transition"
                >
                  <span className="inline-flex items-center gap-1">
                    <span>Hạng</span>
                    {sortField === 'thuHang' && (sortAsc ? '↑' : '↓')}
                  </span>
                </th>
                <th 
                  onClick={() => handleSort('tenNhaCungCap')}
                  className="py-3 px-4 cursor-pointer select-none hover:text-slate-900 transition"
                >
                  <span className="inline-flex items-center gap-1">
                    <span>Nhà cung cấp</span>
                    {sortField === 'tenNhaCungCap' && (sortAsc ? '↑' : '↓')}
                  </span>
                </th>
                <th 
                  onClick={() => handleSort('diemChatLuong')}
                  className="py-3 px-4 text-center cursor-pointer select-none hover:text-slate-900 transition"
                >
                  <span className="inline-flex items-center justify-center gap-1">
                    <span>Chất lượng</span>
                    {sortField === 'diemChatLuong' && (sortAsc ? '↑' : '↓')}
                  </span>
                </th>
                <th 
                  onClick={() => handleSort('diemGiaCa')}
                  className="py-3 px-4 text-center cursor-pointer select-none hover:text-slate-900 transition"
                >
                  <span className="inline-flex items-center justify-center gap-1">
                    <span>Giá cả</span>
                    {sortField === 'diemGiaCa' && (sortAsc ? '↑' : '↓')}
                  </span>
                </th>
                <th 
                  onClick={() => handleSort('diemTienDo')}
                  className="py-3 px-4 text-center cursor-pointer select-none hover:text-slate-900 transition"
                >
                  <span className="inline-flex items-center justify-center gap-1">
                    <span>Tiến độ giao</span>
                    {sortField === 'diemTienDo' && (sortAsc ? '↑' : '↓')}
                  </span>
                </th>
                <th 
                  onClick={() => handleSort('tongDiem')}
                  className="py-3 px-4 text-center font-bold text-slate-800 cursor-pointer select-none hover:text-indigo-600 transition"
                >
                  <span className="inline-flex items-center justify-center gap-1">
                    <span>Điểm tổng kết</span>
                    <span className="text-indigo-600 font-bold">{sortField === 'tongDiem' ? (sortAsc ? '↑' : '↓') : '↓'}</span>
                  </span>
                </th>
                <th 
                  onClick={() => handleSort('soLanDanhGia')}
                  className="py-3 px-4 text-center cursor-pointer select-none hover:text-slate-900 transition"
                >
                  <span className="inline-flex items-center justify-center gap-1">
                    <span>Lượt đánh giá</span>
                    {sortField === 'soLanDanhGia' && (sortAsc ? '↑' : '↓')}
                  </span>
                </th>
                <th className="py-3 px-4 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">Đang nạp bảng xếp hạng...</td>
                </tr>
              ) : sortedRankings.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">Không có dữ liệu nhà cung cấp nào.</td>
                </tr>
              ) : (
                sortedRankings.map((r) => {
                  const totalNum = Number(r.tongDiem) || 0;
                  const totalTheme = getScoreTheme(totalNum);
                  const isUnrated = r.soLanDanhGia === 0;

                  return (
                    <tr key={r.maNhaCungCap} className="hover:bg-slate-50/75 transition">
                      <td className="py-3.5 px-4 text-center">
                        <span className={`font-mono text-xs tabular-nums ${
                          r.thuHang === 1 
                            ? 'text-indigo-600 font-bold' 
                            : r.thuHang <= 3 
                            ? 'text-slate-800 font-bold' 
                            : 'text-slate-400 font-medium'
                        }`}>
                          #{String(r.thuHang).padStart(2, '0')}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900">{r.tenNhaCungCap}</div>
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <ScoreProgressBar value={r.diemChatLuong} isUnrated={isUnrated} />
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <ScoreProgressBar value={r.diemGiaCa} isUnrated={isUnrated} />
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <ScoreProgressBar value={r.diemTienDo} isUnrated={isUnrated} />
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <div className="inline-flex items-baseline justify-center">
                          <span className={`font-mono text-sm font-bold tabular-nums ${isUnrated ? 'text-slate-400' : totalTheme.text}`}>
                            {totalNum.toFixed(1)}
                          </span>
                          <span className="text-slate-400 font-mono text-xs font-normal tabular-nums ml-1">
                            / 10
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-center text-xs text-slate-500 font-mono tabular-nums">
                        {r.soLanDanhGia} lần
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => handleViewHistory(r)}
                            title="Lịch sử đánh giá"
                            className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition cursor-pointer"
                          >
                            <History className="w-4 h-4" />
                          </button>
                          {canRate && (
                            <button
                              onClick={() => handleOpenRate(r.maNhaCungCap)}
                              title="Chấm điểm nhà cung cấp này"
                              className="p-1.5 text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50 rounded-lg transition cursor-pointer"
                            >
                              <PlusCircle className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Chấm điểm nhà cung cấp */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white w-full max-w-lg rounded-2xl border border-slate-200 shadow-xl overflow-hidden p-6 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h2 className="text-base font-semibold text-slate-900">Chấm điểm & Đánh giá Nhà cung cấp</h2>
              <button onClick={() => setIsModalOpen(false)} className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSubmitScore} className="space-y-5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Nhà cung cấp được đánh giá *
                </label>
                <select
                  value={selectedSupplierId}
                  onChange={(e) => setSelectedSupplierId(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                >
                  <option value="">-- Chọn nhà cung cấp --</option>
                  {suppliers.map(s => (
                    <option key={s.maNhaCungCap} value={s.maNhaCungCap}>
                      {s.tenNhaCungCap}
                    </option>
                  ))}
                </select>
              </div>

              {/* Sliders */}
              {(() => {
                const qualityTheme = getScoreTheme(scoreQuality);
                const priceTheme = getScoreTheme(scorePrice);
                const deliveryTheme = getScoreTheme(scoreDelivery);
                const avgTheme = getScoreTheme(Number(liveAvg) || 0);

                const qualityPct = ((scoreQuality - 1) / 9) * 100;
                const pricePct = ((scorePrice - 1) / 9) * 100;
                const deliveryPct = ((scoreDelivery - 1) / 9) * 100;
                const sliderBlue = '#4f46e5';

                return (
                  <>
                    <div className="space-y-4 pt-2">
                      <div>
                        <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                          <span>1. Chất lượng hàng hóa:</span>
                          <span className={`tabular-nums font-mono font-bold transition-colors ${qualityTheme.text}`}>
                            {scoreQuality} / 10
                          </span>
                        </div>
                        <input
                          type="range"
                          min="1"
                          max="10"
                          step="0.5"
                          value={scoreQuality}
                          onChange={(e) => setScoreQuality(parseFloat(e.target.value))}
                          className="rating-slider w-full cursor-pointer"
                          style={{
                            background: `linear-gradient(to right, ${sliderBlue} 0%, ${sliderBlue} ${qualityPct}%, #e2e8f0 ${qualityPct}%, #e2e8f0 100%)`,
                            ['--slider-color' as any]: sliderBlue
                          }}
                        />
                      </div>

                      <div>
                        <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                          <span>2. Mức độ cạnh tranh về giá:</span>
                          <span className={`tabular-nums font-mono font-bold transition-colors ${priceTheme.text}`}>
                            {scorePrice} / 10
                          </span>
                        </div>
                        <input
                          type="range"
                          min="1"
                          max="10"
                          step="0.5"
                          value={scorePrice}
                          onChange={(e) => setScorePrice(parseFloat(e.target.value))}
                          className="rating-slider w-full cursor-pointer"
                          style={{
                            background: `linear-gradient(to right, ${sliderBlue} 0%, ${sliderBlue} ${pricePct}%, #e2e8f0 ${pricePct}%, #e2e8f0 100%)`,
                            ['--slider-color' as any]: sliderBlue
                          }}
                        />
                      </div>

                      <div>
                        <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                          <span>3. Tiến độ giao hàng:</span>
                          <span className={`tabular-nums font-mono font-bold transition-colors ${deliveryTheme.text}`}>
                            {scoreDelivery} / 10
                          </span>
                        </div>
                        <input
                          type="range"
                          min="1"
                          max="10"
                          step="0.5"
                          value={scoreDelivery}
                          onChange={(e) => setScoreDelivery(parseFloat(e.target.value))}
                          className="rating-slider w-full cursor-pointer"
                          style={{
                            background: `linear-gradient(to right, ${sliderBlue} 0%, ${sliderBlue} ${deliveryPct}%, #e2e8f0 ${deliveryPct}%, #e2e8f0 100%)`,
                            ['--slider-color' as any]: sliderBlue
                          }}
                        />
                      </div>
                    </div>

                    {/* Live Score Summary - Hộp trung tính, chỉ đổi màu điểm số */}
                    <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between">
                      <span className="text-sm font-semibold text-slate-700">
                        Điểm tổng kết dự kiến:
                      </span>
                      <div className="flex items-baseline shrink-0 whitespace-nowrap">
                        <span className={`text-xl font-bold font-mono tabular-nums ${avgTheme.scoreText}`}>
                          {liveAvg}
                        </span>
                        <span className="text-xs text-slate-400 font-mono ml-1">
                          / 10.0
                        </span>
                      </div>
                    </div>
                  </>
                );
              })()}

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-medium rounded-lg transition cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg shadow-xs transition cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Đang lưu...' : 'Lưu kết quả chấm điểm'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* History Drawer / Modal */}
      {historySupplier && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white w-full max-w-lg rounded-2xl border border-slate-200 shadow-xl overflow-hidden p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Lịch sử đánh giá nghiệm thu</h3>
                <div className="text-xs text-slate-500 mt-0.5">{historySupplier.tenNhaCungCap}</div>
              </div>
              <button onClick={() => setHistorySupplier(null)} className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {loadingHistory ? (
              <div className="py-8 text-center text-xs text-slate-400">Đang tải lịch sử...</div>
            ) : historyList.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">Chưa có lịch sử chấm điểm cho nhà cung cấp này.</div>
            ) : (
              <div className="space-y-3 max-h-72 overflow-y-auto">
                {historyList.map(item => (
                  <div key={item.maDanhGia} className="p-3 bg-slate-50 rounded-xl border border-slate-100 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Ngày: {new Date(item.ngayDanhGia).toLocaleDateString('vi-VN')}</span>
                      <span className="font-bold text-amber-600 flex items-center gap-1">
                        <Star className="w-3.5 h-3.5 fill-current" />
                        <span>{Number(item.tongDiem).toFixed(1)} / 10</span>
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center text-2xs text-slate-500 bg-white p-2 rounded border border-slate-100">
                      <div>Chất lượng: <strong>{Number(item.diemChatLuong).toFixed(1)}</strong></div>
                      <div>Giá cả: <strong>{Number(item.diemGiaCa).toFixed(1)}</strong></div>
                      <div>Tiến độ: <strong>{Number(item.diemTienDo).toFixed(1)}</strong></div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-2 border-t border-slate-100 text-right">
              <button
                type="button"
                onClick={() => setHistorySupplier(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
