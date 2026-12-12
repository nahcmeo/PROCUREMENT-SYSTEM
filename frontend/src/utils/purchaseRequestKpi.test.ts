import { calculateKpiStats, getStatusKpiGroup, matchesKpiGroup, KPI_CARD_DEFINITIONS } from './purchaseRequestKpi';
import { YeuCauMuaSam } from '../types';

function runTests() {
  console.log('--- Running KPI Logic Tests ---');

  // Test 1: Verify all card definitions have unique non-overlapping statuses
  const allStatuses = new Set<string>();
  for (const card of KPI_CARD_DEFINITIONS) {
    if (card.id === 'ALL') continue;
    for (const status of card.statuses) {
      if (allStatuses.has(status)) {
        throw new Error(`Trạng thái ${status} bị trùng lặp ở nhiều thẻ!`);
      }
      allStatuses.add(status);
    }
  }
  console.log('✓ Test 1: Không có trạng thái nào bị gán trùng lặp vào nhiều thẻ KPI.');

  // Test 2: Verify seed sample data
  const samplePRs: YeuCauMuaSam[] = [
    { maYeuCau: 1, tieuDe: 'Laptop Dell', trangThai: 'CHO_DUYET', tongTienDuKien: 85000000, ngayTao: '', nguoiYeuCau: { maNguoiDung: 1, hoVaTen: 'A' } as any },
    { maYeuCau: 2, tieuDe: 'Màn hình Dell', trangThai: 'CHO_DUYET_CAP_2', tongTienDuKien: 50000000, ngayTao: '', nguoiYeuCau: { maNguoiDung: 1, hoVaTen: 'A' } as any },
    { maYeuCau: 3, tieuDe: 'Máy trạm Workstation', trangThai: 'DA_CHON_NCC', tongTienDuKien: 88000000, ngayTao: '', nguoiYeuCau: { maNguoiDung: 1, hoVaTen: 'A' } as any },
    { maYeuCau: 4, tieuDe: 'Văn phòng phẩm', trangThai: 'CHO_BAO_GIA', tongTienDuKien: 8500000, ngayTao: '', nguoiYeuCau: { maNguoiDung: 1, hoVaTen: 'A' } as any },
    { maYeuCau: 5, tieuDe: 'Máy in đa năng', trangThai: 'DA_DUYET', tongTienDuKien: 12000000, ngayTao: '', nguoiYeuCau: { maNguoiDung: 1, hoVaTen: 'A' } as any },
    { maYeuCau: 6, tieuDe: 'Thiết bị hội nghị', trangThai: 'TU_CHOI', tongTienDuKien: 24000000, ngayTao: '', nguoiYeuCau: { maNguoiDung: 1, hoVaTen: 'A' } as any }
  ];

  const stats = calculateKpiStats(samplePRs);

  if (stats.totalCount !== 6) throw new Error(`Expected totalCount 6, got ${stats.totalCount}`);
  if (stats.pendingCount !== 2) throw new Error(`Expected pendingCount 2, got ${stats.pendingCount}`);
  if (stats.approvedCount !== 1) throw new Error(`Expected approvedCount 1, got ${stats.approvedCount}`);
  if (stats.processingCount !== 2) throw new Error(`Expected processingCount 2, got ${stats.processingCount}`);
  if (stats.rejectedCount !== 1) throw new Error(`Expected rejectedCount 1, got ${stats.rejectedCount}`);

  const sumCounts = stats.pendingCount + stats.approvedCount + stats.processingCount + stats.rejectedCount;
  if (sumCounts !== stats.totalCount) {
    throw new Error(`Tổng các thẻ (${sumCounts}) không bằng totalCount (${stats.totalCount})!`);
  }
  console.log(`✓ Test 2: Tổng các thẻ (${stats.pendingCount} + ${stats.approvedCount} + ${stats.processingCount} + ${stats.rejectedCount} = ${sumCounts}) khớp chính xác Tổng số yêu cầu (${stats.totalCount}).`);

  // Test 3: Verify amount summation
  const expectedTotalAmount = 85000000 + 50000000 + 88000000 + 8500000 + 12000000 + 24000000;
  if (stats.totalAmount !== expectedTotalAmount) {
    throw new Error(`Expected totalAmount ${expectedTotalAmount}, got ${stats.totalAmount}`);
  }
  const sumAmounts = stats.pendingAmount + stats.approvedAmount + stats.processingAmount + stats.rejectedAmount;
  if (sumAmounts !== stats.totalAmount) {
    throw new Error(`Tổng số tiền các thẻ (${sumAmounts}) không bằng totalAmount (${stats.totalAmount})!`);
  }
  console.log(`✓ Test 3: Tổng ngân sách các thẻ (${sumAmounts.toLocaleString()} đ) khớp chính xác tổng giá trị dự kiến.`);

  // Test 4: Verify matchesKpiGroup filtering
  const pendingFiltered = samplePRs.filter(pr => matchesKpiGroup(pr, 'PENDING'));
  if (pendingFiltered.length !== 2) throw new Error(`Filter PENDING expected 2, got ${pendingFiltered.length}`);
  const processingFiltered = samplePRs.filter(pr => matchesKpiGroup(pr, 'PROCESSING'));
  if (processingFiltered.length !== 2) throw new Error(`Filter PROCESSING expected 2, got ${processingFiltered.length}`);
  const rejectedFiltered = samplePRs.filter(pr => matchesKpiGroup(pr, 'REJECTED'));
  if (rejectedFiltered.length !== 1) throw new Error(`Filter REJECTED expected 1, got ${rejectedFiltered.length}`);

  console.log('✓ Test 4: Lọc bảng theo thẻ KPI trả về đúng các bản ghi tương ứng.');

  console.log('🎉 ALL KPI LOGIC TESTS PASSED SUCCESSFULLY!');
}

runTests();
