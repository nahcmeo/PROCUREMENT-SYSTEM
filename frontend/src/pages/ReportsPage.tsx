import React, { useState, useEffect, useMemo, useRef } from 'react';
import { flushSync } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { 
  Calendar, Filter, RotateCcw, AlertTriangle, X,
  Building2, Search, FileText, ShoppingBag, 
  Clock, CheckCircle2, ChevronRight, Store, Award
} from 'lucide-react';
import api from '../services/api';
import { StatusBadge } from '../components/StatusBadge';
import { DEPARTMENTS } from '../types';

interface ReportStats {
  tongTienDuKien: number;
  tongTienThucTe: number;
  chenhLechTietKiem: number;
  tongSoPR: number;
  tongSoPO: number;
  prTheoTrangThai: Record<string, number>;
  poTheoTrangThai: Record<string, number>;
  danhSachPR: any[];
  danhSachPO: any[];
}

interface ReportsPageProps {
  onBreadcrumbChange?: (sub?: string, show?: boolean) => void;
}

type TableTab = 'PO' | 'PR';
type PresetPeriod = 'all' | 'today' | 'this_month' | 'this_quarter' | 'this_year' | 'custom';
type ToggleMode = 'monthly' | 'cumulative';

/** Smooth 60fps count-up interpolation for KPI numbers, respecting prefers-reduced-motion. */
function useAnimatedNumber(target: number, duration = 380): number {
  const [display, setDisplay] = useState(target);
  const currentRef = useRef(target);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || currentRef.current === target) {
      currentRef.current = target;
      setDisplay(target);
      return;
    }

    const startVal = currentRef.current;
    const delta = target - startVal;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const nextVal = Math.round(startVal + delta * eased);
      currentRef.current = nextVal;
      setDisplay(nextVal);
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        currentRef.current = target;
        setDisplay(target);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target, duration]);

  return display;
}

/** Progressive View Transitions API helper with instant fallback on unsupported browsers. */
function runViewTransition(update: () => void) {
  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => { finished: Promise<void> };
  };
  if (!prefersReduced && typeof doc.startViewTransition === 'function') {
    doc.startViewTransition(() => {
      flushSync(update);
    });
  } else {
    update();
  }
}

export const ReportsPage: React.FC<ReportsPageProps> = ({ onBreadcrumbChange }) => {
  const navigate = useNavigate();
  const [stats, setStats] = useState<ReportStats | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [tuNgay, setTuNgay] = useState<string>('2026-01-01');
  const [denNgay, setDenNgay] = useState<string>('2026-12-31');
  const [phongBan, setPhongBan] = useState<string>('all');
  const [selectedPeriod, setSelectedPeriod] = useState<PresetPeriod>('this_year');
  const [chartMode, setChartMode] = useState<ToggleMode>('monthly');
  const [activeTab, setActiveTab] = useState<TableTab>('PO');
  const [tableSearch, setTableSearch] = useState<string>('');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string | null>(null);
  const [hoveredMonthIndex, setHoveredMonthIndex] = useState<number | null>(null);
  const [hoveredDept, setHoveredDept] = useState<string | null>(null);
  const [tablePage, setTablePage] = useState<number>(1);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; title: string; desc?: string } | null>(null);

  useEffect(() => {
    if (onBreadcrumbChange) {
      onBreadcrumbChange('Báo cáo thống kê mua sắm', false);
    }
    loadData('2026-01-01', '2026-12-31', 'all');
  }, []);

  const loadData = async (from = tuNgay, to = denNgay, dept = phongBan) => {
    setLoading(true);
    try {
      const params: any = {};
      if (from) params.tuNgay = from;
      if (to) params.denNgay = to;
      if (dept && dept !== 'all') params.phongBan = dept;

      const res = await api.get<ReportStats>('/bao-cao/thong-ke', { params });
      setStats(res.data);
      setLastUpdated(new Date());
      setBanner(null);
    } catch (err: any) {
      console.warn('API /bao-cao/thong-ke unreachable or error:', err);
      setBanner({
        type: 'error',
        title: 'Không thể tải dữ liệu báo cáo',
        desc: 'Máy chủ chưa phản hồi hoặc mất kết nối. Vui lòng kiểm tra lại và bấm Áp dụng.'
      });
    } finally {
      setLoading(false);
    }
  };

  const handlePeriodPreset = (period: PresetPeriod) => {
    setSelectedPeriod(period);
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const toDateStr = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

    let from = '';
    let to = '';

    if (period === 'today') {
      from = toDateStr(now);
      to = toDateStr(now);
    } else if (period === 'this_month') {
      const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
      from = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`;
      to = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(lastDay)}`;
    } else if (period === 'this_quarter') {
      const qStartMonth = Math.floor(now.getMonth() / 3) * 3;
      const qEnd = new Date(now.getFullYear(), qStartMonth + 3, 0);
      from = `${now.getFullYear()}-${pad(qStartMonth + 1)}-01`;
      to = toDateStr(qEnd);
    } else if (period === 'this_year') {
      from = `${now.getFullYear()}-01-01`;
      to = `${now.getFullYear()}-12-31`;
    } else if (period === 'all') {
      from = '';
      to = '';
    } else {
      return;
    }

    setTuNgay(from);
    setDenNgay(to);
    loadData(from, to, phongBan);
  };

  const handleApplyFilter = (e: React.FormEvent) => {
    e.preventDefault();
    if (tuNgay && denNgay && tuNgay > denNgay) {
      setBanner({
        type: 'error',
        title: 'Khoảng thời gian không hợp lệ',
        desc: 'Ngày bắt đầu không được lớn hơn ngày kết thúc.'
      });
      return;
    }
    loadData(tuNgay, denNgay, phongBan);
  };

  const handleReset = () => {
    setTuNgay('2026-01-01');
    setDenNgay('2026-12-31');
    setPhongBan('all');
    setSelectedPeriod('this_year');
    setSelectedStatusFilter(null);
    setTableSearch('');
    loadData('2026-01-01', '2026-12-31', 'all');
  };

  const formatVND = (val?: number) => {
    if (val === undefined || val === null) return '0 đ';
    return `${new Intl.NumberFormat('vi-VN').format(Math.round(val))} đ`;
  };

  const formatCompactVND = (num: number): string => {
    if (num >= 1000000000) {
      return `${(num / 1000000000).toFixed(1).replace(/\.0$/, '')} tỷ đ`;
    }
    if (num >= 1000000) {
      return `${(num / 1000000).toFixed(1).replace(/\.0$/, '')} tr đ`;
    }
    return formatVND(num);
  };

  // Base Data from Backend
  const effectivePO = useMemo(() => {
    if (stats && Array.isArray(stats.danhSachPO)) return stats.danhSachPO;
    return [];
  }, [stats]);

  const effectivePR = useMemo(() => {
    if (stats && Array.isArray(stats.danhSachPR)) return stats.danhSachPR;
    return [];
  }, [stats]);

  // Target Year from date filters
  const targetYear = useMemo(() => {
    if (denNgay) {
      const yr = new Date(denNgay).getFullYear();
      if (!isNaN(yr)) return yr;
    }
    if (tuNgay) {
      const yr = new Date(tuNgay).getFullYear();
      if (!isNaN(yr)) return yr;
    }
    return 2026;
  }, [tuNgay, denNgay]);

  // Calculations based on PRs and POs
  const {
    approvedBudget,
    actualSpend,
    uncommittedBudget,
    approvedCount,
    totalPRCount,
    disbursementRate,
    uncommittedRate,
    totalPOCount,
    completedPOCount,
    shippingPOCount,
    statusGroups,
    totalEstimatedBudget
  } = useMemo(() => {
    const prList = effectivePR;
    const poList = effectivePO;

    // Approved PRs: DA_DUYET, DA_CHON_NCC, CHO_BAO_GIA, DA_HOAN_THANH
    const approvedPRs = prList.filter((p: any) => 
      ['DA_DUYET', 'DA_CHON_NCC', 'CHO_BAO_GIA', 'DA_HOAN_THANH'].includes(p.trangThai)
    );
    const approvedSum = approvedPRs.reduce((sum: number, p: any) => sum + (p.tongTienDuKien || 0), 0);
    const actualSum = (stats?.tongTienThucTe) ?? poList.reduce((sum: number, p: any) => sum + (p.tongTien || 0), 0);
    const uncommittedSum = Math.max(approvedSum - actualSum, 0);

    const disbRate = approvedSum > 0 ? ((actualSum / approvedSum) * 100).toFixed(1) : '0.0';
    const uncommitRate = approvedSum > 0 ? ((uncommittedSum / approvedSum) * 100).toFixed(1) : '0.0';

    const compPo = stats?.poTheoTrangThai?.DA_NHAN_DU ?? poList.filter((p: any) => p.trangThai === 'DA_NHAN_DU').length;
    const shipPo = stats?.poTheoTrangThai?.DANG_GIAO_HANG ?? poList.filter((p: any) => p.trangThai === 'DANG_GIAO_HANG').length;
    const activePoCount = poList.filter((p: any) => p.trangThai !== 'DA_HUY').length;

    // 4 Status Breakdown groups
    const pendingList = prList.filter((p: any) => ['CHO_DUYET', 'CHO_DUYET_CAP_2'].includes(p.trangThai));
    const buyingList = prList.filter((p: any) => ['CHO_BAO_GIA', 'DA_CHON_NCC', 'DANG_MUA'].includes(p.trangThai));
    const level1List = prList.filter((p: any) => p.trangThai === 'DA_DUYET');
    const rejectedList = prList.filter((p: any) => p.trangThai === 'TU_CHOI');

    const totalPrs = prList.length || 1;

    const calcGroup = (title: string, list: any[], colorDot: string, statuses: string[]) => {
      const sum = list.reduce((s: number, p: any) => s + (p.tongTienDuKien || 0), 0);
      const count = list.length;
      const pct = prList.length > 0 ? ((count / prList.length) * 100).toFixed(1) : '0.0';
      const allCodes = list.map((p: any) => `PR-${String(p.maYeuCau).padStart(3, '0')}`);
      const codes = allCodes.length > 3 ? `${allCodes.slice(0, 3).join(', ')} +${allCodes.length - 3}` : allCodes.join(', ');
      return { title, count, pct, sum, codes, colorDot, statuses };
    };

    const groups = [
      calcGroup('Chờ phê duyệt', pendingList, 'bg-amber-500', ['CHO_DUYET', 'CHO_DUYET_CAP_2']),
      calcGroup('Đang mua sắm (RFQ)', buyingList, 'bg-indigo-600', ['CHO_BAO_GIA', 'DA_CHON_NCC', 'DANG_MUA']),
      calcGroup('Đã duyệt cấp 1', level1List, 'bg-emerald-500', ['DA_DUYET']),
      calcGroup('Bị từ chối duyệt', rejectedList, 'bg-rose-500', ['TU_CHOI']),
    ];

    const totalEstimated = stats?.tongTienDuKien ?? prList.reduce((s: number, p: any) => s + (p.tongTienDuKien || 0), 0);

    return {
      approvedBudget: approvedSum,
      actualSpend: actualSum,
      uncommittedBudget: uncommittedSum,
      approvedCount: approvedPRs.length,
      totalPRCount: prList.length,
      disbursementRate: disbRate,
      uncommittedRate: uncommitRate,
      totalPOCount: activePoCount,
      completedPOCount: compPo,
      shippingPOCount: shipPo,
      statusGroups: groups,
      totalEstimatedBudget: totalEstimated
    };
  }, [stats, effectivePR, effectivePO]);

  const animatedApprovedBudget = useAnimatedNumber(approvedBudget);
  const animatedActualSpend = useAnimatedNumber(actualSpend);
  const animatedUncommittedBudget = useAnimatedNumber(uncommittedBudget);
  const animatedCompletedPO = useAnimatedNumber(completedPOCount);
  const animatedTotalPO = useAnimatedNumber(totalPOCount);

  // 12 Months Bar Chart Data - 100% computed from real PRs and POs
  const { monthlyChartData, chartMaxScale, yTicks, defaultHighlightIndex } = useMemo(() => {
    const monthlyPR = new Array(12).fill(0);
    const monthlyPO = new Array(12).fill(0);

    effectivePR.forEach((pr: any) => {
      if (!['DA_DUYET', 'DA_CHON_NCC', 'CHO_BAO_GIA', 'DA_HOAN_THANH'].includes(pr.trangThai)) return;
      if (!pr.ngayTao) return;
      const d = new Date(pr.ngayTao);
      if (isNaN(d.getTime())) return;
      if (d.getFullYear() === targetYear) {
        const m = d.getMonth();
        if (m >= 0 && m < 12) {
          monthlyPR[m] += (pr.tongTienDuKien || 0);
        }
      }
    });

    effectivePO.forEach((po: any) => {
      if (po.trangThai === 'DA_HUY') return;
      const dateStr = po.ngayDatHang || po.ngayTao;
      if (!dateStr) return;
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return;
      if (d.getFullYear() === targetYear) {
        const m = d.getMonth();
        if (m >= 0 && m < 12) {
          monthlyPO[m] += (po.tongTien || 0);
        }
      }
    });

    const finalPR = new Array(12).fill(0);
    const finalPO = new Array(12).fill(0);

    if (chartMode === 'cumulative') {
      let runPR = 0;
      let runPO = 0;
      for (let i = 0; i < 12; i++) {
        runPR += monthlyPR[i];
        runPO += monthlyPO[i];
        finalPR[i] = runPR;
        finalPO[i] = runPO;
      }
    } else {
      for (let i = 0; i < 12; i++) {
        finalPR[i] = monthlyPR[i];
        finalPO[i] = monthlyPO[i];
      }
    }

    const rawMax = Math.max(...finalPR, ...finalPO, 0);
    let scale = 120000000;
    if (rawMax > 0) {
      if (rawMax <= 60000000) scale = 60000000;
      else if (rawMax <= 120000000) scale = 120000000;
      else if (rawMax <= 180000000) scale = 180000000;
      else if (rawMax <= 240000000) scale = 240000000;
      else if (rawMax <= 300000000) scale = 300000000;
      else {
        const p = Math.pow(10, Math.floor(Math.log10(rawMax)));
        scale = Math.ceil(rawMax / (p * 6)) * p * 6;
      }
    }

    const step = scale / 6;
    const ticks = [scale, step * 5, step * 4, step * 3, step * 2, step, 0];

    let maxMonthIdx = -1;
    let maxValInMonth = 0;
    for (let i = 0; i < 12; i++) {
      const v = finalPO[i] > 0 ? finalPO[i] : finalPR[i];
      if (v > maxValInMonth) {
        maxValInMonth = v;
        maxMonthIdx = i;
      }
    }
    const defaultHighlight = maxMonthIdx >= 0 ? maxMonthIdx : 10;

    const data = Array.from({ length: 12 }, (_, i) => {
      const prVal = finalPR[i];
      const poVal = finalPO[i];
      return {
        month: `T${i + 1}`,
        monthIndex: i,
        prVal,
        poVal,
        isHighlight: i === defaultHighlight
      };
    });

    return {
      monthlyChartData: data,
      chartMaxScale: scale,
      yTicks: ticks,
      defaultHighlightIndex: defaultHighlight
    };
  }, [effectivePR, effectivePO, targetYear, chartMode]);

  // Department Colors Palette for Donut
  const DEPT_COLORS = [
    { stroke: '#4f46e5', bg: 'bg-indigo-600', text: 'text-indigo-600' },
    { stroke: '#06b6d4', bg: 'bg-cyan-500', text: 'text-cyan-500' },
    { stroke: '#10b981', bg: 'bg-emerald-500', text: 'text-emerald-500' },
    { stroke: '#f59e0b', bg: 'bg-amber-500', text: 'text-amber-500' },
    { stroke: '#ec4899', bg: 'bg-pink-500', text: 'text-pink-500' },
    { stroke: '#8b5cf6', bg: 'bg-violet-500', text: 'text-violet-500' },
  ];

  const getCleanDeptInfo = (rawName: string) => {
    const name = (rawName || '').trim();
    const stripped = name.replace(/^Phòng\s+/i, '').trim();
    if (/marketing/i.test(stripped)) {
      return { fullName: 'Phòng Marketing', shortName: 'Marketing', code: 'MKT' };
    }
    if (/cntt|công nghệ thông tin|it/i.test(stripped)) {
      return { fullName: 'Phòng IT', shortName: 'IT', code: 'IT' };
    }
    if (/hành chính/i.test(stripped)) {
      return { fullName: 'Phòng Hành Chính', shortName: 'Hành chính', code: 'HC' };
    }
    if (/kế toán/i.test(stripped)) {
      return { fullName: 'Phòng Kế Toán', shortName: 'Kế toán', code: 'KT' };
    }
    if (/mua sắm/i.test(stripped)) {
      return { fullName: 'Phòng Mua Sắm', shortName: 'Mua sắm', code: 'MS' };
    }
    return { fullName: name || 'Khác', shortName: stripped || 'Khác', code: (stripped.slice(0, 3) || 'KHA').toUpperCase() };
  };

  // Department Spend Breakdown - 100% computed from real POs & PRs
  const deptSpendData = useMemo(() => {
    const spendMap: Record<string, { spend: number; poCount: number }> = {};
    const prMap: Record<string, { count: number; statuses: string[] }> = {};

    DEPARTMENTS.forEach(d => {
      spendMap[d] = { spend: 0, poCount: 0 };
      prMap[d] = { count: 0, statuses: [] };
    });

    effectivePO.forEach((po: any) => {
      if (po.trangThai === 'DA_HUY') return;
      const deptRaw = po.yeuCauMuaSam?.nguoiYeuCau?.phongBan || po.phongBan;
      if (!deptRaw) return;
      const info = getCleanDeptInfo(deptRaw);
      const key = info.fullName;
      if (!spendMap[key]) spendMap[key] = { spend: 0, poCount: 0 };
      spendMap[key].spend += (po.tongTien || 0);
      spendMap[key].poCount += 1;
    });

    effectivePR.forEach((pr: any) => {
      const deptRaw = pr.nguoiYeuCau?.phongBan || pr.phongBan;
      if (!deptRaw) return;
      const info = getCleanDeptInfo(deptRaw);
      const key = info.fullName;
      if (!prMap[key]) prMap[key] = { count: 0, statuses: [] };
      prMap[key].count += 1;
      if (pr.trangThai) prMap[key].statuses.push(pr.trangThai);
    });

    const totalPOSpend = Object.values(spendMap).reduce((sum, item) => sum + item.spend, 0);

    const allDeptKeys = Array.from(new Set([...Object.keys(spendMap), ...Object.keys(prMap)]));
    const depts = allDeptKeys.map(key => {
      const info = getCleanDeptInfo(key);
      const spend = spendMap[key]?.spend || 0;
      const poCount = spendMap[key]?.poCount || 0;
      const prCount = prMap[key]?.count || 0;
      const statuses = prMap[key]?.statuses || [];

      const pct = totalPOSpend > 0 ? (spend / totalPOSpend) * 100 : 0;

      let pendingNote = 'Chưa ký đơn PO';
      if (spend === 0) {
        if (statuses.some(s => s === 'CHO_DUYET' || s === 'CHO_DUYET_CAP_2')) {
          pendingNote = 'Chờ duyệt PR';
        } else if (statuses.some(s => s === 'CHO_BAO_GIA' || s === 'DA_CHON_NCC' || s === 'DANG_MUA')) {
          pendingNote = 'Chờ báo giá';
        } else if (statuses.some(s => s === 'DA_DUYET')) {
          pendingNote = 'Đã duyệt cấp 1';
        } else if (statuses.some(s => s === 'TU_CHOI')) {
          pendingNote = 'Từ chối duyệt';
        } else {
          pendingNote = 'Chưa ký đơn PO';
        }
      }

      return {
        fullName: info.fullName,
        shortName: info.shortName,
        code: info.code,
        spend,
        poCount,
        prCount,
        pct,
        pendingNote
      };
    });

    depts.sort((a, b) => b.spend - a.spend || b.prCount - a.prCount);

    const C = 2 * Math.PI * 38;
    let currentOffset = 0;
    const slices = depts
      .filter(d => d.pct > 0)
      .map((d, index) => {
        const color = DEPT_COLORS[index % DEPT_COLORS.length];
        const strokeLength = (d.pct / 100) * C;
        const dasharray = `${strokeLength} ${C - strokeLength}`;
        const dashoffset = -currentOffset;
        currentOffset += strokeLength;
        return {
          ...d,
          color,
          dasharray,
          dashoffset
        };
      });

    const topDept = depts[0] || {
      fullName: 'Chưa có',
      shortName: 'Chưa có',
      code: '---',
      spend: 0,
      pct: 0,
      pendingNote: ''
    };

    const otherDepts = depts.slice(1);
    const otherSpend = otherDepts.reduce((sum, d) => sum + d.spend, 0);
    const otherPct = Math.max(0, 100 - topDept.pct);

    return {
      depts,
      slices,
      topDept,
      otherSpend,
      otherPct,
      totalPOSpend
    };
  }, [effectivePO, effectivePR]);

  // Top Suppliers List - 100% computed from real POs
  const { topSuppliers, activeSuppliersCount } = useMemo(() => {
    // Build supplier map purely from real PO data — no hardcoded baseline
    const suppMap: Record<string, { id: number; name: string; taxCode: string; poCount: number; totalVal: number }> = {};

    effectivePO.forEach((po: any) => {
      if (po.trangThai === 'DA_HUY') return;
      const ncc = po.nhaCungCap;
      const tax = ncc?.maSoThue ? `MST: ${ncc.maSoThue}` : `NCC-${ncc?.maNhaCungCap || 'unknown'}`;
      const name = ncc?.tenNhaCungCap?.replace(/^Công ty (TNHH|Cổ Phần|CP)\s+/i, '') || 'Nhà cung cấp';

      if (!suppMap[tax]) {
        suppMap[tax] = {
          id: ncc?.maNhaCungCap || Object.keys(suppMap).length + 1,
          name,
          taxCode: ncc?.maSoThue ? `MST: ${ncc.maSoThue}` : '—',
          poCount: 0,
          totalVal: 0
        };
      }

      suppMap[tax].poCount += 1;
      suppMap[tax].totalVal += (po.tongTien || 0);
    });

    const totalPOVal = Object.values(suppMap).reduce((sum, s) => sum + s.totalVal, 0);

    const list = Object.values(suppMap).map(s => {
      const share = totalPOVal > 0 ? Math.round((s.totalVal / totalPOVal) * 100) : 0;
      return {
        ...s,
        share,
        active: s.poCount > 0
      };
    });

    list.sort((a, b) => b.totalVal - a.totalVal || b.poCount - a.poCount);
    const activeCount = list.filter(s => s.active).length;

    return {
      topSuppliers: list.slice(0, 5),
      activeSuppliersCount: activeCount
    };
  }, [effectivePO]);

  const filteredPO = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    return effectivePO.filter((po: any) => {
      const matchSearch = !q || 
        po.soDonHang?.toLowerCase().includes(q) ||
        po.nhaCungCap?.tenNhaCungCap?.toLowerCase().includes(q) ||
        po.yeuCauMuaSam?.nguoiYeuCau?.phongBan?.toLowerCase().includes(q);
      return matchSearch;
    });
  }, [effectivePO, tableSearch]);

  const filteredPR = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    return effectivePR.filter((pr: any) => {
      const matchSearch = !q || 
        pr.tieuDe?.toLowerCase().includes(q) ||
        `PR-${String(pr.maYeuCau).padStart(3, '0')}`.toLowerCase().includes(q) ||
        pr.nguoiYeuCau?.hoVaTen?.toLowerCase().includes(q) ||
        pr.nguoiYeuCau?.phongBan?.toLowerCase().includes(q);

      const matchStatus = !selectedStatusFilter || selectedStatusFilter === pr.trangThai ||
        (selectedStatusFilter === 'CHO_DUYET' && ['CHO_DUYET', 'CHO_DUYET_CAP_2'].includes(pr.trangThai)) ||
        (selectedStatusFilter === 'DANG_MUA' && ['CHO_BAO_GIA', 'DA_CHON_NCC', 'DANG_MUA'].includes(pr.trangThai));

      return matchSearch && matchStatus;
    });
  }, [effectivePR, tableSearch, selectedStatusFilter]);

  return (
    <div className="space-y-4 pb-16 text-slate-800">
      {/* Toast Banner */}
      {banner && (
        <div className={`p-3 rounded-xl border flex items-center justify-between shadow-xs ${
          banner.type === 'success' ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-rose-50 border-rose-200 text-rose-900'
        }`}>
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <div>
              <div className="font-semibold text-xs">{banner.title}</div>
              {banner.desc && <div className="text-xs opacity-90 mt-0.5">{banner.desc}</div>}
            </div>
          </div>
          <button onClick={() => setBanner(null)} className="p-1 hover:bg-black/5 rounded cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* SECTION A: Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 tracking-tight text-balance">Báo cáo thống kê mua sắm</h1>
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-100 whitespace-nowrap shrink-0">
              Q{Math.floor(new Date().getMonth() / 3) + 1} / {targetYear}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5 text-pretty">
            Tổng hợp ngân sách dự toán đã duyệt, tiến độ giải ngân đơn hàng PO và hiệu quả hoạt động mua sắm
          </p>
        </div>

        <div className="flex items-center gap-1.5 text-xs text-slate-500 self-start md:self-center font-normal whitespace-nowrap tabular-nums">
          {loading ? (
            <>
              <RotateCcw className="w-3.5 h-3.5 text-indigo-600 animate-spin shrink-0" />
              <span>Đang tải dữ liệu…</span>
            </>
          ) : (
            <>
              <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>
                {lastUpdated
                  ? `Cập nhật: ${lastUpdated.toLocaleDateString('vi-VN')} ${lastUpdated.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`
                  : 'Chưa đồng bộ'}
              </span>
            </>
          )}
        </div>
      </div>

      {/* SECTION A: Global Filter Card */}
      <div className="bg-white rounded-xl border border-slate-200/90 p-3.5 shadow-2xs space-y-2.5">
        {/* Row 1: Department selector */}
        <div className="flex flex-wrap items-center gap-2 pb-2 border-b border-slate-100">
          <Building2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <span className="text-xs font-semibold text-slate-700 whitespace-nowrap">Phòng ban:</span>
          <select
            value={phongBan}
            aria-label="Lọc theo phòng ban"
            onChange={(e) => {
              setPhongBan(e.target.value);
              loadData(tuNgay, denNgay, e.target.value);
            }}
            className="w-full sm:w-auto px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 cursor-pointer"
          >
            <option value="all">Tất cả phòng ban</option>
            {DEPARTMENTS.map((dept) => (
              <option key={dept} value={dept}>{dept}</option>
            ))}
          </select>
        </div>

        {/* Row 2: Date presets, custom range inputs & actions */}
        <form onSubmit={handleApplyFilter} className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Segmented Period Tabs */}
          <div className="flex flex-wrap items-center bg-slate-100/90 p-0.5 rounded-lg gap-0.5 w-full sm:w-auto">
            {[
              { id: 'all', label: 'Tất cả' },
              { id: 'today', label: 'Hôm nay' },
              { id: 'this_month', label: 'Tháng này' },
              { id: 'this_quarter', label: 'Quý này' },
              { id: 'this_year', label: 'Năm nay' },
              { id: 'custom', label: 'Tùy chỉnh' },
            ].map(p => {
              const active = selectedPeriod === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handlePeriodPreset(p.id as PresetPeriod)}
                  className={`px-2.5 py-1 sm:py-0.5 rounded-md text-xs transition-colors cursor-pointer whitespace-nowrap ${
                    active 
                      ? 'bg-white text-indigo-700 font-semibold shadow-2xs border border-indigo-100/60' 
                      : 'text-slate-600 hover:text-slate-900 font-medium'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          {/* Date range inputs */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 w-full sm:w-auto">
            <div className="flex items-center gap-1 text-xs text-slate-600 font-medium whitespace-nowrap">
              <Calendar className="w-3 h-3 text-slate-500 shrink-0" />
              <span>Kỳ:</span>
            </div>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5 w-full sm:w-auto">
              <input
                type="date"
                aria-label="Từ ngày"
                value={tuNgay}
                onChange={(e) => {
                  setTuNgay(e.target.value);
                  setSelectedPeriod('custom');
                }}
                className="w-full sm:w-auto px-2 py-1 sm:py-0.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
              <span className="hidden sm:inline text-slate-400 text-xs shrink-0">–</span>
              <input
                type="date"
                aria-label="Đến ngày"
                value={denNgay}
                onChange={(e) => {
                  setDenNgay(e.target.value);
                  setSelectedPeriod('custom');
                }}
                className="w-full sm:w-auto px-2 py-1 sm:py-0.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex items-center justify-end gap-1.5 w-full sm:w-auto">
            <button
              type="submit"
              className="h-7 px-3 bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-lg text-xs shadow-2xs transition-colors cursor-pointer flex items-center gap-1 whitespace-nowrap"
            >
              <Filter className="w-3 h-3" />
              <span>Áp dụng</span>
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="h-7 px-2.5 border border-slate-200 hover:bg-slate-50 text-slate-600 rounded-lg text-xs font-medium transition-colors cursor-pointer flex items-center gap-1 whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Đặt lại</span>
            </button>
          </div>
        </form>
      </div>

      {/* SECTION B: 4 Summary KPI Strip */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        {/* Card 1: Tổng dự toán đã duyệt */}
        <div className="p-4 flex flex-col justify-between">
          <span className="text-xs font-medium text-slate-600">
            Tổng dự toán đã duyệt
          </span>
          <div className="mt-2">
            <div className="text-lg sm:text-xl font-semibold tabular-nums text-slate-900 tracking-tight">
              {formatVND(animatedApprovedBudget)}
            </div>
            <div className="text-xs text-slate-500 mt-1 tabular-nums">
              Từ {approvedCount}/{totalPRCount} yêu cầu duyệt
            </div>
          </div>
        </div>

        {/* Card 2: Đã cam kết hợp đồng (PO) */}
        <div className="p-4 flex flex-col justify-between">
          <span className="text-xs font-medium text-slate-600">
            Đã cam kết hợp đồng (PO)
          </span>
          <div className="mt-2">
            <div className="text-lg sm:text-xl font-semibold tabular-nums text-slate-900 tracking-tight">
              {formatVND(animatedActualSpend)}
            </div>
            <div className="text-xs text-slate-500 mt-1 tabular-nums">
              Chiếm {disbursementRate}% dự toán
            </div>
          </div>
        </div>

        {/* Card 3: Dự toán chưa lập PO */}
        <div className="p-4 flex flex-col justify-between">
          <span className="text-xs font-medium text-slate-600">
            Dự toán chưa lập PO
          </span>
          <div className="mt-2">
            <div className="text-lg sm:text-xl font-semibold tabular-nums text-slate-900 tracking-tight">
              {formatVND(animatedUncommittedBudget)}
            </div>
            <div className="text-xs text-slate-500 mt-1 tabular-nums">
              {uncommittedRate}% chưa cam kết PO
            </div>
          </div>
        </div>

        {/* Card 4: Tỷ lệ nghiệm thu hoàn tất */}
        <div className="p-4 flex flex-col justify-between">
          <span className="text-xs font-medium text-slate-600">
            Tỷ lệ nghiệm thu hoàn tất
          </span>
          <div className="mt-2">
            <div className="text-lg sm:text-xl font-semibold tabular-nums text-slate-900 tracking-tight">
              {animatedCompletedPO} / {animatedTotalPO} đơn <span className="text-xs text-slate-500 font-normal ml-0.5">({totalPOCount > 0 ? Math.round((completedPOCount / totalPOCount) * 100) : 0}%)</span>
            </div>
            <div className="text-xs text-slate-500 mt-1 tabular-nums">
              {shippingPOCount} PO đang giao hàng
            </div>
          </div>
        </div>
      </div>

      {/* SECTION C: Chart & Status Breakdown (Middle 2-Column Grid) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left Column: Dự toán đã duyệt và cam kết PO (Bar Chart) */}
        <div className="lg:col-span-8 bg-white p-4 rounded-xl border border-slate-200/90 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div>
                <h3 className="font-semibold text-sm sm:text-base text-slate-900">Dự toán đã duyệt và cam kết PO</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  So sánh ngân sách dự toán duyệt và giá trị PO ký kết năm {targetYear}
                </p>
              </div>

              {/* Toggle Mode: Theo tháng / Lũy kế */}
              <div className="flex items-center bg-slate-100 p-0.5 rounded-lg text-xs self-start sm:self-center">
                <button
                  type="button"
                  onClick={() => runViewTransition(() => setChartMode('monthly'))}
                  className={`px-2.5 py-0.5 rounded-md transition-colors cursor-pointer ${
                    chartMode === 'monthly' ? 'bg-white text-slate-900 font-semibold shadow-2xs' : 'text-slate-500 hover:text-slate-900 font-medium'
                  }`}
                >
                  Theo tháng
                </button>
                <button
                  type="button"
                  onClick={() => runViewTransition(() => setChartMode('cumulative'))}
                  className={`px-2.5 py-0.5 rounded-md transition-colors cursor-pointer ${
                    chartMode === 'cumulative' ? 'bg-white text-slate-900 font-semibold shadow-2xs' : 'text-slate-500 hover:text-slate-900 font-medium'
                  }`}
                >
                  Lũy kế
                </button>
              </div>
            </div>

            {/* Legends */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-2.5">
              <span className="flex items-center gap-1.5 text-xs font-medium text-slate-600 whitespace-nowrap">
                <span className="w-2 h-2 rounded-xs bg-[#4f46e5] inline-block shrink-0" />
                Dự toán PR đã duyệt
              </span>
              <span className="flex items-center gap-1.5 text-xs font-medium text-slate-600 whitespace-nowrap">
                <span className="w-2 h-2 rounded-xs bg-[#059669] inline-block shrink-0" />
                Cam kết PO thực tế
              </span>
            </div>

            {/* Chart Graphic Area */}
            <div className="mt-1 pt-16 relative overflow-x-auto custom-scrollbar pb-1">
              <div className="min-w-[460px]">
                {/* Plot Area: Y-axis Ticks + Gridlines + Bars aligned to exact 0..max height */}
                <div className="flex items-stretch h-44 relative">
                  {/* Y-axis Ticks */}
                  <div className="w-11 shrink-0 h-full flex flex-col justify-between text-right pr-2 text-xs text-slate-500 font-medium select-none tabular-nums leading-none">
                    {yTicks.map((tick, idx) => {
                      const label = tick >= 1000000 
                        ? `${(tick / 1000000).toFixed(tick % 1000000 === 0 ? 0 : 1)} tr` 
                        : (tick === 0 ? '0' : `${tick}`);
                      return (
                        <span key={idx}>{label}</span>
                      );
                    })}
                  </div>

                  {/* Grid Lines & Bars Container */}
                  <div className="flex-1 h-full relative">
                    {/* Horizontal Grid lines */}
                    <div className="absolute inset-0 flex flex-col justify-between pointer-events-none">
                      {yTicks.map((_, idx) => (
                        <div 
                          key={idx} 
                          className={`w-full ${idx === yTicks.length - 1 ? 'border-b border-slate-200' : 'border-b border-dashed border-slate-100'}`} 
                        />
                      ))}
                    </div>

                    {/* 12 Months Bars */}
                    <div 
                      onMouseLeave={() => setHoveredMonthIndex(null)}
                      className="absolute inset-0 flex items-end justify-between px-1.5"
                    >
                      {monthlyChartData.map((item, idx) => {
                        const isHighlighted = hoveredMonthIndex !== null 
                          ? hoveredMonthIndex === idx 
                          : item.isHighlight;
                        
                        const prHeight = chartMaxScale > 0 
                          ? Math.min(Math.round((item.prVal / chartMaxScale) * 100), 100) 
                          : 0;
                        const poHeight = chartMaxScale > 0 
                          ? Math.min(Math.round((item.poVal / chartMaxScale) * 100), 100) 
                          : 0;

                        const tooltipAlign = idx <= 1 ? 'left-0' : idx >= 10 ? 'right-0' : 'left-1/2 -translate-x-1/2';

                        return (
                          <div 
                            key={item.month}
                            tabIndex={0}
                            onMouseEnter={() => setHoveredMonthIndex(idx)}
                            onFocus={() => setHoveredMonthIndex(idx)}
                            onBlur={() => setHoveredMonthIndex(null)}
                            aria-label={`${item.month}/${targetYear}: Dự toán PR ${formatVND(item.prVal)}, Cam kết PO ${formatVND(item.poVal)}`}
                            className="flex-1 flex flex-col items-center h-full justify-end relative group cursor-pointer rounded-md hover:bg-slate-50/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 transition-colors"
                          >
                            {/* Floating dark tooltip only when hovered or keyboard-focused */}
                            {hoveredMonthIndex === idx && (item.prVal > 0 || item.poVal > 0) && (
                              <div className={`absolute -top-16 ${tooltipAlign} z-20 flex flex-col items-center pointer-events-none`}>
                                <div className="bg-slate-900 text-white px-2.5 py-1 rounded-lg shadow-lg text-left whitespace-nowrap space-y-0.5">
                                  <div className="text-xs font-semibold text-slate-300">
                                    {item.month}/{targetYear}
                                  </div>
                                  {item.prVal > 0 && (
                                    <div className="text-xs font-semibold tabular-nums flex items-center gap-1.5">
                                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 inline-block" />
                                      <span>PR: {formatVND(item.prVal)}</span>
                                    </div>
                                  )}
                                  {item.poVal > 0 && (
                                    <div className="text-xs font-semibold tabular-nums flex items-center gap-1.5">
                                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block" />
                                      <span>PO: {formatVND(item.poVal)}</span>
                                    </div>
                                  )}
                                </div>
                                <div className="w-0 h-0 border-x-3 border-x-transparent border-t-3 border-t-slate-900" />
                              </div>
                            )}

                            {/* Bars Pair */}
                            <div className="flex items-end gap-1 h-full">
                              {/* PR Bar */}
                              <div
                                style={{ height: item.prVal > 0 ? `${Math.max(prHeight, 4)}%` : '0%' }}
                                className={`w-2.5 sm:w-3 rounded-t-xs transition-[height,background-color] duration-200 ${
                                  item.prVal > 0
                                    ? (isHighlighted ? 'bg-[#4f46e5]' : 'bg-indigo-200/90 hover:bg-indigo-300')
                                    : 'bg-transparent'
                                }`}
                                title={`${item.month}/${targetYear} - Dự toán PR: ${formatVND(item.prVal)}`}
                              />
                              {/* PO Bar */}
                              <div
                                style={{ height: item.poVal > 0 ? `${Math.max(poHeight, 4)}%` : '0%' }}
                                className={`w-2.5 sm:w-3 rounded-t-xs transition-[height,background-color] duration-200 ${
                                  item.poVal > 0
                                    ? (isHighlighted ? 'bg-[#059669]' : 'bg-emerald-200/90 hover:bg-emerald-300')
                                    : 'bg-transparent'
                                }`}
                                title={`${item.month}/${targetYear} - Cam kết PO: ${formatVND(item.poVal)}`}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* X-axis Month Labels (separate row below the 0 baseline) */}
                <div className="flex items-center mt-2">
                  <div className="w-11 shrink-0" />
                  <div className="flex-1 flex items-center justify-between px-1.5">
                    {monthlyChartData.map((item, idx) => {
                      const isHighlighted = hoveredMonthIndex !== null 
                        ? hoveredMonthIndex === idx 
                        : item.isHighlight;
                      return (
                        <div
                          key={item.month}
                          className={`flex-1 text-center text-xs select-none ${
                            isHighlighted ? 'font-semibold text-indigo-600' : 'text-slate-500 font-medium'
                          }`}
                        >
                          {item.month}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Chart Footer Note */}
          <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600 font-medium">
            <span>Tỷ lệ giải ngân PO: <span className="font-semibold text-slate-900 tabular-nums">{disbursementRate}%</span></span>
          </div>
        </div>

        {/* Right Column: Trạng thái yêu cầu mua sắm (PR Status Breakdown) */}
        <div className="lg:col-span-4 bg-white p-4 rounded-xl border border-slate-200/90 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h3 className="font-semibold text-sm sm:text-base text-slate-900">Trạng thái yêu cầu mua sắm</h3>
                <span className="bg-slate-100 text-slate-700 font-semibold text-xs px-1.5 py-0.5 rounded tabular-nums">
                  {totalPRCount} PR
                </span>
              </div>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Tổng ngân sách: {formatVND(totalEstimatedBudget)}
            </p>

            {/* 4 Status Rows (clickable to filter PR table below) */}
            <div className="mt-3.5 space-y-1.5">
              {statusGroups.map((group) => (
                <button
                  key={group.title}
                  type="button"
                  onClick={() => runViewTransition(() => {
                    setSelectedStatusFilter(group.statuses[0]);
                    setActiveTab('PR');
                    setTablePage(1);
                  })}
                  className="w-full text-left p-2 rounded-xl border border-transparent hover:border-slate-200 hover:bg-slate-50/80 transition-colors flex items-center justify-between cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                >
                  {/* Left: Dot, Title, Sub */}
                  <div className="flex items-start gap-2">
                    <span className={`w-2 h-2 rounded-full ${group.colorDot} shrink-0 mt-1`} />
                    <div>
                      <div className="text-xs font-semibold text-slate-800">{group.title}</div>
                      <div className="text-xs text-slate-500 mt-0.5 font-medium">
                        {group.count} phiếu • {group.pct}%
                      </div>
                    </div>
                  </div>

                  {/* Right: Amount & Code chip */}
                  <div className="text-right shrink-0 ml-2">
                    <div className="text-xs font-semibold text-slate-900 tabular-nums">
                      {formatVND(group.sum)}
                    </div>
                    <div className="text-xs text-slate-500 font-mono mt-0.5 truncate max-w-[130px] ml-auto" title={group.codes}>
                      {group.codes}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Footer Action */}
          <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">Bấm để xem danh sách chi tiết</span>
            <button
              type="button"
              onClick={() => navigate('/yeu-cau-mua-sam')}
              className="text-indigo-600 font-semibold hover:underline cursor-pointer flex items-center gap-0.5"
            >
              <span>4 trạng thái</span>
              <ChevronRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>

      {/* SECTION D: Department Spend Structure & Top Suppliers */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left Card (~38%): Cơ cấu chi tiêu phòng ban */}
        <div className="lg:col-span-5 bg-white p-5 rounded-xl border border-slate-200/90 shadow-2xs flex flex-col justify-between gap-4 min-h-[300px]">
          <div>
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-sm sm:text-base text-slate-900">Cơ cấu chi tiêu phòng ban</h3>
              <span className="text-xs text-slate-500 bg-slate-100 px-2 py-0.5 rounded font-medium">
                Phạm vi: {phongBan === 'all' ? 'Toàn cty' : phongBan}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Phân bổ chi tiêu PO đã ký kết hợp đồng theo phòng ban đề xuất
            </p>
          </div>

          {/* Two Mini Stat Blocks */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="p-2.5 bg-slate-50/80 rounded-xl border border-slate-100">
              <div 
                className="text-xs text-slate-500 font-medium truncate" 
                title={deptSpendData.totalPOSpend > 0 ? deptSpendData.topDept.fullName : 'Phòng ban chi tiêu nhiều nhất'}
              >
                {deptSpendData.totalPOSpend > 0 ? deptSpendData.topDept.fullName : 'Phòng ban chi tiêu nhiều nhất'}
              </div>
              <div className="text-xs sm:text-sm font-semibold text-slate-900 tabular-nums mt-0.5">
                {formatVND(deptSpendData.totalPOSpend > 0 ? deptSpendData.topDept.spend : 0)}
              </div>
              <div className="text-xs font-semibold text-indigo-600 mt-0.5">
                {deptSpendData.totalPOSpend > 0 ? `${deptSpendData.topDept.pct.toFixed(0)}% chi tiêu PO` : 'Chưa có đơn PO'}
              </div>
            </div>

            <div className="p-2.5 bg-slate-50/80 rounded-xl border border-slate-100">
              <div className="text-xs text-slate-500 font-medium">Các phòng ban khác</div>
              <div className="text-xs sm:text-sm font-semibold text-slate-900 tabular-nums mt-0.5">
                {formatVND(deptSpendData.totalPOSpend > 0 ? deptSpendData.otherSpend : 0)}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                {deptSpendData.otherSpend > 0 ? `${deptSpendData.otherPct.toFixed(0)}% chi tiêu PO` : 'Chưa ký đơn PO'}
              </div>
            </div>
          </div>

          {/* Donut Chart & Legend Row */}
          <div className="pt-1 flex flex-col sm:flex-row items-center sm:items-start justify-between gap-4">
            {/* SVG Donut Chart */}
            <div className="relative w-28 h-28 shrink-0 flex items-center justify-center">
              <svg
                className="w-28 h-28 transform -rotate-90"
                viewBox="0 0 100 100"
                role="img"
                aria-label="Biểu đồ cơ cấu chi tiêu phòng ban"
              >
                {/* Background Ring */}
                <circle
                  cx="50"
                  cy="50"
                  r="38"
                  className="stroke-slate-100"
                  strokeWidth="11"
                  fill="transparent"
                />
                {/* Active Dynamic Rings */}
                {deptSpendData.slices.length > 0 ? (
                  deptSpendData.slices.map((slice) => {
                    const isDimmed = hoveredDept !== null && hoveredDept !== slice.fullName;
                    return (
                      <circle
                        key={slice.fullName}
                        cx="50"
                        cy="50"
                        r="38"
                        stroke={slice.color.stroke}
                        strokeWidth={hoveredDept === slice.fullName ? '13' : '11'}
                        strokeDasharray={slice.dasharray}
                        strokeDashoffset={slice.dashoffset}
                        fill="transparent"
                        onMouseEnter={() => setHoveredDept(slice.fullName)}
                        onMouseLeave={() => setHoveredDept(null)}
                        className={`transition-[opacity,stroke-width] duration-200 cursor-pointer ${isDimmed ? 'opacity-35' : 'opacity-100'}`}
                      />
                    );
                  })
                ) : (
                  <circle
                    cx="50"
                    cy="50"
                    r="38"
                    stroke="#cbd5e1"
                    strokeWidth="11"
                    fill="transparent"
                  />
                )}
              </svg>
              {/* Center Text (responds to hovered department slice/row) */}
              {(() => {
                const activeDept = hoveredDept
                  ? deptSpendData.depts.find((d) => d.fullName === hoveredDept) || deptSpendData.topDept
                  : deptSpendData.topDept;
                return (
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <span className="text-base font-semibold text-slate-900 leading-none tabular-nums">
                      {deptSpendData.totalPOSpend > 0 ? `${activeDept.pct.toFixed(0)}%` : '0%'}
                    </span>
                    <span className="text-xs font-medium text-slate-500 mt-0.5">
                      {deptSpendData.totalPOSpend > 0 || hoveredDept ? activeDept.code : 'PO'}
                    </span>
                  </div>
                );
              })()}
            </div>

            {/* Department Breakdown Legend */}
            <div
              className="w-full sm:flex-1 space-y-1 text-xs max-h-[140px] overflow-y-auto pr-1.5 custom-scrollbar"
              onMouseLeave={() => setHoveredDept(null)}
            >
              {deptSpendData.depts.map((dept, dIdx) => {
                const color = DEPT_COLORS[dIdx % DEPT_COLORS.length];
                const hasSpend = dept.spend > 0;
                const isRowActive = hoveredDept === dept.fullName;
                return (
                  <div
                    key={dept.fullName}
                    onMouseEnter={() => setHoveredDept(dept.fullName)}
                    className={`flex flex-col sm:flex-row sm:items-center justify-between gap-0.5 sm:gap-2 px-1.5 py-1 sm:py-0.5 rounded-md transition-colors cursor-default ${
                      isRowActive ? 'bg-indigo-50/70 text-slate-900' : (hasSpend ? '' : 'text-slate-500')
                    }`}
                  >
                    <span className="flex items-center gap-1.5 font-medium text-slate-700 min-w-0">
                      <span className={`w-1.5 h-1.5 rounded-full shrink-0 inline-block ${hasSpend ? color.bg : 'bg-slate-300'}`} />
                      <span className="truncate">{dept.shortName}</span>
                    </span>
                    {hasSpend ? (
                      <span className="font-semibold text-slate-900 tabular-nums shrink-0">
                        {formatCompactVND(dept.spend)} ({dept.pct.toFixed(0)}%)
                      </span>
                    ) : (
                      <span className="text-xs font-medium shrink-0">
                        0 đ ({dept.pendingNote})
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Card (~62%): Nhà cung cấp nhận thầu hàng đầu */}
        <div className="lg:col-span-7 bg-white p-5 rounded-xl border border-slate-200/90 shadow-2xs flex flex-col justify-start gap-4">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
              <h3 className="font-semibold text-sm sm:text-base text-slate-900">Nhà cung cấp nhận thầu hàng đầu</h3>
              <span className="inline-flex items-center gap-1.5 bg-amber-50 text-amber-800 border border-amber-200 text-xs px-2.5 py-0.5 rounded-full font-medium self-start sm:self-auto sm:whitespace-nowrap max-w-full">
                <Award className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>{activeSuppliersCount} Nhà cung cấp có Đơn hàng ký kết</span>
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Bảng xếp hạng giá trị giải ngân theo đối tác cung ứng PO
            </p>
          </div>

          {/* Mobile Supplier Cards (< sm) */}
          <div className="sm:hidden divide-y divide-slate-100">
            {topSuppliers.map((supp) => (
              <div key={supp.id} className="py-2.5 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className={`font-semibold text-xs ${supp.active ? 'text-slate-900' : 'text-slate-700'}`}>
                      {supp.name}
                    </div>
                    <div className="text-xs text-slate-500 font-mono mt-0.5">{supp.taxCode}</div>
                  </div>
                  <span className={`text-xs font-medium shrink-0 ${supp.active ? 'text-slate-700' : 'text-slate-500'}`}>
                    {supp.poCount} PO
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className={`text-xs font-bold tabular-nums ${supp.active ? 'text-slate-900' : 'text-slate-500 font-medium'}`}>
                    {formatVND(supp.totalVal)}
                  </span>
                  <div className="flex items-center gap-2 w-28">
                    <div className="h-1.5 flex-1 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${supp.active ? 'bg-indigo-600' : 'bg-slate-200'}`}
                        style={{ width: `${supp.share}%` }}
                      />
                    </div>
                    <span className="text-xs font-semibold text-slate-600 tabular-nums shrink-0">{supp.share}%</span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Supplier Rankings Table (>= sm) */}
          <div className="hidden sm:block overflow-x-auto max-h-[240px] overflow-y-auto custom-scrollbar">
            <table className="w-full text-left">
              <thead className="sticky top-0 bg-white z-10">
                <tr className="text-xs font-semibold text-slate-500 border-b border-slate-100">
                  <th className="pb-2 bg-white">Tên nhà cung cấp</th>
                  <th className="pb-2 text-center bg-white">Số PO</th>
                  <th className="pb-2 text-right bg-white">Tổng giá trị</th>
                  <th className="pb-2 pl-4 bg-white">Tỷ trọng</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {topSuppliers.map((supp) => (
                  <tr key={supp.id} className="hover:bg-slate-50/60 transition-colors">
                    {/* Supplier Name & MST */}
                    <td className="py-2.5">
                      <div>
                        <div className={`font-semibold ${supp.active ? 'text-slate-900' : 'text-slate-700'}`}>
                          {supp.name}
                        </div>
                        <div className="text-xs text-slate-500 font-mono mt-0.5">
                          {supp.taxCode}
                        </div>
                      </div>
                    </td>

                    {/* PO Count */}
                    <td className="py-2.5 text-center">
                      <span className={`font-medium ${supp.active ? 'text-slate-700' : 'text-slate-500'}`}>
                        {supp.poCount} PO
                      </span>
                    </td>

                    {/* Total Value */}
                    <td className="py-2.5 text-right">
                      <span className={`font-semibold tabular-nums ${supp.active ? 'text-slate-900' : 'text-slate-500 font-medium'}`}>
                        {formatVND(supp.totalVal)}
                      </span>
                    </td>

                    {/* Progress Bar & Percentage */}
                    <td className="py-2.5 pl-4">
                      <div className="space-y-1 w-20">
                        <div className="text-xs font-semibold text-slate-500 tabular-nums">
                          {supp.share}%
                        </div>
                        <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${supp.active ? 'bg-indigo-600' : 'bg-slate-200'}`}
                            style={{ width: `${supp.share}%` }}
                          />
                        </div>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* SECTION E: Detailed Transactions Table Card */}
      <div
        className="bg-white rounded-xl border border-slate-200/90 shadow-2xs overflow-hidden"
        style={{ viewTransitionName: 'report-transactions-panel' }}
      >
        {/* Table Toolbar / Controls */}
        <div className="p-3 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          {/* Tabs */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => runViewTransition(() => {
                setActiveTab('PO');
                setSelectedStatusFilter(null);
              })}
              className={`px-3 py-1.5 rounded-lg text-xs flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'PO'
                  ? 'bg-indigo-50 text-indigo-700 font-semibold border border-indigo-100/90 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 font-medium hover:bg-slate-50'
              }`}
            >
              <ShoppingBag className="w-3 h-3 shrink-0" />
              <span>Đơn mua hàng PO ({effectivePO.length})</span>
            </button>

            <button
              type="button"
              onClick={() => runViewTransition(() => setActiveTab('PR'))}
              className={`px-3 py-1.5 rounded-lg text-xs flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'PR'
                  ? 'bg-indigo-50 text-indigo-700 font-semibold border border-indigo-100/90 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 font-medium hover:bg-slate-50'
              }`}
            >
              <FileText className="w-3 h-3 shrink-0" />
              <span>Phiếu yêu cầu PR ({effectivePR.length})</span>
            </button>
          </div>

          {/* Right Tools: Search input */}
          <div className="flex items-center justify-end gap-2.5 w-full lg:w-auto">
            {/* Search Input */}
            <div className="relative flex-1 sm:flex-none sm:w-64 min-w-[180px]">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                aria-label="Tìm kiếm"
                placeholder={activeTab === 'PO' ? 'Tìm theo số PO, nhà cung cấp' : 'Tìm theo mã PR, nội dung, người tạo'}
                value={tableSearch}
                onChange={(e) => {
                  setTableSearch(e.target.value);
                  setTablePage(1);
                }}
                className="w-full pl-7 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>
          </div>
        </div>

        {/* Status filter banner if clicked from section C */}
        {selectedStatusFilter && activeTab === 'PR' && (
          <div className="px-3 py-1.5 bg-indigo-50/60 border-b border-indigo-100 flex items-center justify-between text-xs text-indigo-900">
            <span>Đang lọc theo trạng thái: <strong>{selectedStatusFilter}</strong></span>
            <button
              type="button"
              onClick={() => {
                setSelectedStatusFilter(null);
                setTablePage(1);
              }}
              className="text-indigo-600 hover:underline cursor-pointer font-medium"
            >
              Xóa bộ lọc
            </button>
          </div>
        )}

        {/* Table Content: Mobile Cards (< md) + Desktop Table (>= md) */}
        {(() => {
          const PAGE_SIZE = 10;
          const activeList = activeTab === 'PO' ? filteredPO : filteredPR;
          const totalItems = activeList.length;
          const totalTablePages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));
          const safePage = Math.min(tablePage, totalTablePages);
          const startIdx = (safePage - 1) * PAGE_SIZE;
          const pagedPO = filteredPO.slice(startIdx, startIdx + PAGE_SIZE);
          const pagedPR = filteredPR.slice(startIdx, startIdx + PAGE_SIZE);

          return (
            <>
              <div className="md:hidden divide-y divide-slate-100">
                {activeTab === 'PO' ? (
                  pagedPO.length === 0 ? (
                    <div className="py-8 px-4 text-center text-slate-500 text-xs">
                      Không tìm thấy đơn mua hàng nào phù hợp.
                    </div>
                  ) : (
                    pagedPO.map((po: any) => (
                      <div key={po.maDonHang} className="p-3.5 space-y-1.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold font-mono text-indigo-600">{po.soDonHang}</span>
                          <StatusBadge status={po.trangThai || 'DANG_GIAO_HANG'} />
                        </div>
                        <div className="font-semibold text-slate-800">
                          {po.nhaCungCap?.tenNhaCungCap || '-'}
                        </div>
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                          <span className="truncate">
                            {po.yeuCauMuaSam?.nguoiYeuCau?.phongBan || po.phongBan || '-'} · {po.ngayDatHang ? new Date(po.ngayDatHang).toLocaleDateString('vi-VN') : '-'}
                          </span>
                          <span className="font-bold tabular-nums text-slate-900 whitespace-nowrap shrink-0">
                            {formatVND(po.tongTien)}
                          </span>
                        </div>
                      </div>
                    ))
                  )
                ) : (
                  pagedPR.length === 0 ? (
                    <div className="py-8 px-4 text-center text-slate-500 text-xs">
                      Không tìm thấy yêu cầu mua sắm nào phù hợp.
                    </div>
                  ) : (
                    pagedPR.map((pr: any) => (
                      <div key={pr.maYeuCau} className="p-3.5 space-y-1.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-bold text-indigo-600">PR-{String(pr.maYeuCau).padStart(3, '0')}</span>
                          <StatusBadge status={pr.trangThai} amount={pr.tongTienDuKien} />
                        </div>
                        <div className="font-medium text-slate-800">{pr.tieuDe}</div>
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                          <span className="truncate">{pr.nguoiYeuCau?.hoVaTen} · {pr.nguoiYeuCau?.phongBan || '-'}</span>
                          <span className="font-bold tabular-nums text-slate-900 whitespace-nowrap shrink-0">{formatVND(pr.tongTienDuKien)}</span>
                        </div>
                      </div>
                    ))
                  )
                )}
              </div>

              <div className="hidden md:block overflow-x-auto">
                {activeTab === 'PO' ? (
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="text-xs font-semibold text-slate-600 border-b border-slate-100 bg-slate-50/60">
                        <th className="py-2.5 px-4 whitespace-nowrap">Số đơn PO</th>
                        <th className="py-2.5 px-4 whitespace-nowrap">Thuộc PR</th>
                        <th className="py-2.5 px-4 whitespace-nowrap">Nhà cung cấp đối tác</th>
                        <th className="py-2.5 px-4 whitespace-nowrap">Phòng ban</th>
                        <th className="py-2.5 px-4 text-right whitespace-nowrap">Giá trị PO</th>
                        <th className="py-2.5 px-4 whitespace-nowrap">Trạng thái</th>
                        <th className="py-2.5 px-4 whitespace-nowrap">Ngày đặt</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {pagedPO.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-6 text-center text-slate-500 text-xs">
                            Không tìm thấy đơn mua hàng nào phù hợp
                          </td>
                        </tr>
                      ) : (
                        pagedPO.map((po: any) => (
                          <tr key={po.maDonHang} className="hover:bg-slate-50/75 transition-colors">
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span className="font-semibold font-mono text-indigo-600 text-xs">
                                {po.soDonHang}
                              </span>
                            </td>
                            <td className="py-3 px-4 font-mono text-slate-600 font-medium text-xs whitespace-nowrap">
                              {po.yeuCauMuaSam ? `PR-${String(po.yeuCauMuaSam.maYeuCau).padStart(3, '0')}` : '-'}
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-semibold text-slate-800 text-xs">
                                {po.nhaCungCap?.tenNhaCungCap || '-'}
                              </div>
                              {po.nhaCungCap?.maSoThue && (
                                <div className="text-xs text-slate-500 font-mono mt-0.5">
                                  MST: {po.nhaCungCap.maSoThue}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <div className="flex items-center gap-1.5 font-medium text-slate-700 text-xs">
                                <span className="w-1.5 h-1.5 rounded-full bg-blue-500 inline-block" />
                                <span>{po.yeuCauMuaSam?.nguoiYeuCau?.phongBan || po.phongBan || '-'}</span>
                              </div>
                            </td>
                            <td className="py-3 px-4 text-right font-semibold tabular-nums text-slate-900 text-xs whitespace-nowrap">
                              {formatVND(po.tongTien)}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <StatusBadge status={po.trangThai || 'DANG_GIAO_HANG'} />
                            </td>
                            <td className="py-3 px-4 text-slate-600 tabular-nums text-xs whitespace-nowrap">
                              {po.ngayDatHang ? new Date(po.ngayDatHang).toLocaleDateString('vi-VN') : '-'}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="text-xs font-semibold text-slate-600 border-b border-slate-100 bg-slate-50/60">
                        <th className="py-2.5 px-4 whitespace-nowrap">Mã yêu cầu</th>
                        <th className="py-2.5 px-4">Nội dung</th>
                        <th className="py-2.5 px-4 whitespace-nowrap">Người tạo / Phòng ban</th>
                        <th className="py-2.5 px-4 text-right whitespace-nowrap">Tổng dự toán</th>
                        <th className="py-2.5 px-4 whitespace-nowrap">Trạng thái</th>
                        <th className="py-2.5 px-4 whitespace-nowrap">Ngày tạo</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {pagedPR.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-6 text-center text-slate-500 text-xs">
                            Không tìm thấy yêu cầu mua sắm nào phù hợp
                          </td>
                        </tr>
                      ) : (
                        pagedPR.map((pr: any) => (
                          <tr key={pr.maYeuCau} className="hover:bg-slate-50/75 transition-colors">
                            <td className="py-3 px-4 font-mono font-semibold text-indigo-600 text-xs whitespace-nowrap">
                              PR-{String(pr.maYeuCau).padStart(3, '0')}
                            </td>
                            <td className="py-3 px-4 font-medium text-slate-800 text-xs">
                              {pr.tieuDe}
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-medium text-slate-800 text-xs">{pr.nguoiYeuCau?.hoVaTen}</div>
                              <div className="text-xs text-slate-500">{pr.nguoiYeuCau?.phongBan || '-'}</div>
                            </td>
                            <td className="py-3 px-4 text-right font-semibold tabular-nums text-slate-900 text-xs whitespace-nowrap">
                              {formatVND(pr.tongTienDuKien)}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <StatusBadge status={pr.trangThai} amount={pr.tongTienDuKien} />
                            </td>
                            <td className="py-3 px-4 text-slate-600 tabular-nums text-xs whitespace-nowrap">
                              {new Date(pr.ngayTao).toLocaleDateString('vi-VN')}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Table Pagination Footer */}
              <div className="p-3 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-2.5 text-xs text-slate-500">
                <div className="text-center sm:text-left tabular-nums">
                  Hiển thị <span className="font-semibold text-slate-700">{totalItems === 0 ? 0 : startIdx + 1}–{Math.min(startIdx + PAGE_SIZE, totalItems)}</span> trên tổng số{' '}
                  <span className="font-semibold text-slate-700">{totalItems}</span>{' '}
                  {activeTab === 'PO' ? 'đơn đặt hàng PO' : 'phiếu yêu cầu PR'}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setTablePage(p => Math.max(1, p - 1))}
                    className={`px-2.5 py-1 border border-slate-200 rounded-lg font-medium text-xs transition-colors ${
                      safePage <= 1
                        ? 'text-slate-400 cursor-not-allowed bg-slate-50'
                        : 'text-slate-700 bg-white hover:bg-slate-50 cursor-pointer'
                    }`}
                  >
                    Trước
                  </button>
                  {Array.from({ length: totalTablePages }, (_, i) => i + 1).map((pNum) => (
                    <button
                      key={pNum}
                      type="button"
                      onClick={() => setTablePage(pNum)}
                      aria-current={pNum === safePage ? 'page' : undefined}
                      className={`w-7 h-7 rounded-lg font-semibold flex items-center justify-center text-xs transition-colors cursor-pointer tabular-nums ${
                        pNum === safePage
                          ? 'bg-indigo-600 text-white'
                          : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {pNum}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={safePage >= totalTablePages}
                    onClick={() => setTablePage(p => Math.min(totalTablePages, p + 1))}
                    className={`px-2.5 py-1 border border-slate-200 rounded-lg font-medium text-xs transition-colors ${
                      safePage >= totalTablePages
                        ? 'text-slate-400 cursor-not-allowed bg-slate-50'
                        : 'text-slate-700 bg-white hover:bg-slate-50 cursor-pointer'
                    }`}
                  >
                    Sau
                  </button>
                </div>
              </div>
            </>
          );
        })()}
      </div>
    </div>
  );
};
