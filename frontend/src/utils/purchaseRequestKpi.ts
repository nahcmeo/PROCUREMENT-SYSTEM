import { YeuCauMuaSam } from '../types';

export type KpiGroupId = 'ALL' | 'PENDING' | 'APPROVED' | 'PROCESSING' | 'REJECTED';

export interface KpiCardDefinition {
  id: KpiGroupId;
  label: string;
  description: string;
  statuses: string[];
  textColor: string;
  subtextColor: string;
}

// Bảng ánh xạ tập trung: mỗi trạng thái thuộc DUY NHẤT một nhóm KPI
export const KPI_CARD_DEFINITIONS: KpiCardDefinition[] = [
  {
    id: 'ALL',
    label: 'Tất cả yêu cầu',
    description: 'Trong phạm vi của bạn',
    statuses: [],
    textColor: 'text-slate-900',
    subtextColor: 'text-slate-600'
  },
  {
    id: 'PENDING',
    label: 'Chờ duyệt',
    description: 'dự kiến',
    statuses: ['CHO_DUYET', 'CHO_DUYET_CAP_2'],
    textColor: 'text-amber-800',
    subtextColor: 'text-amber-800'
  },
  {
    id: 'APPROVED',
    label: 'Hoàn tất phê duyệt',
    description: 'dự kiến',
    statuses: ['DA_DUYET'],
    textColor: 'text-emerald-700',
    subtextColor: 'text-emerald-700'
  },
  {
    id: 'PROCESSING',
    label: 'Đang mua',
    description: 'dự kiến',
    statuses: ['CHO_BAO_GIA', 'DA_CHON_NCC', 'DA_HOAN_THANH', 'DANG_MUA'],
    textColor: 'text-blue-700',
    subtextColor: 'text-blue-700'
  },
  {
    id: 'REJECTED',
    label: 'Từ chối duyệt',
    description: 'dự kiến',
    statuses: ['TU_CHOI'],
    textColor: 'text-rose-700',
    subtextColor: 'text-rose-700'
  }
];

/**
 * Xác định nhóm KPI từ trạng thái yêu cầu
 */
export const getStatusKpiGroup = (status: string): KpiGroupId => {
  for (const card of KPI_CARD_DEFINITIONS) {
    if (card.id !== 'ALL' && card.statuses.includes(status)) {
      return card.id;
    }
  }
  return 'PROCESSING';
};

export interface KpiStatsResult {
  totalCount: number;
  totalAmount: number;
  pendingCount: number;
  pendingAmount: number;
  approvedCount: number;
  approvedAmount: number;
  processingCount: number;
  processingAmount: number;
  rejectedCount: number;
  rejectedAmount: number;
}

/**
 * Tính toán số liệu thống kê KPI từ danh sách yêu cầu.
 * Đảm bảo: pendingCount + approvedCount + processingCount + rejectedCount === totalCount
 */
export const calculateKpiStats = (items: YeuCauMuaSam[]): KpiStatsResult => {
  let totalAmount = 0;
  let pendingCount = 0;
  let pendingAmount = 0;
  let approvedCount = 0;
  let approvedAmount = 0;
  let processingCount = 0;
  let processingAmount = 0;
  let rejectedCount = 0;
  let rejectedAmount = 0;

  for (const item of items) {
    const amount = Number(item.tongTienDuKien) || 0;
    totalAmount += amount;

    const group = getStatusKpiGroup(item.trangThai);
    switch (group) {
      case 'PENDING':
        pendingCount++;
        pendingAmount += amount;
        break;
      case 'APPROVED':
        approvedCount++;
        approvedAmount += amount;
        break;
      case 'PROCESSING':
        processingCount++;
        processingAmount += amount;
        break;
      case 'REJECTED':
        rejectedCount++;
        rejectedAmount += amount;
        break;
    }
  }

  return {
    totalCount: items.length,
    totalAmount,
    pendingCount,
    pendingAmount,
    approvedCount,
    approvedAmount,
    processingCount,
    processingAmount,
    rejectedCount,
    rejectedAmount
  };
};

/**
 * Kiểm tra xem một yêu cầu có khớp với nhóm KPI được chọn hay không
 */
export const matchesKpiGroup = (item: YeuCauMuaSam, kpiGroupId: KpiGroupId): boolean => {
  if (kpiGroupId === 'ALL') return true;
  return getStatusKpiGroup(item.trangThai) === kpiGroupId;
};
