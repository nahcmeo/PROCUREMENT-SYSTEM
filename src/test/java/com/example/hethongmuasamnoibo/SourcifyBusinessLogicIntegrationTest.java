package com.example.hethongmuasamnoibo;

import com.example.hethongmuasamnoibo.entity.*;
import com.example.hethongmuasamnoibo.repository.*;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class SourcifyBusinessLogicIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;

    @Autowired private DanhGiaNhaCungCapRepository danhGiaRepository;
    @Autowired private ChiTietDonMuaHangRepository chiTietPoRepository;
    @Autowired private DonMuaHangRepository donMuaHangRepository;
    @Autowired private ChiTietBaoGiaRepository chiTietBaoGiaRepository;
    @Autowired private BaoGiaRepository baoGiaRepository;
    @Autowired private NhatKyPheDuyetRepository nhatKyRepository;
    @Autowired private ChiTietYeuCauRepository chiTietPrRepository;
    @Autowired private YeuCauMuaSamRepository prRepository;
    @Autowired private SanPhamRepository sanPhamRepository;
    @Autowired private DanhMucHangRepository danhMucRepository;
    @Autowired private NhaCungCapRepository nccRepository;
    @Autowired private HanMucPheDuyetRepository hanMucRepository;
    @Autowired private NguoiDungRepository nguoiDungRepository;
    @Autowired private VaiTroRepository vaiTroRepository;

    private NguoiDung adminUser;
    private NguoiDung reqIt;
    private NguoiDung tpIt;
    private NguoiDung tpHr;
    private NguoiDung giamDoc;
    private NguoiDung purchaser;
    private NguoiDung lockedUser;
    private NhaCungCap nccA;
    private NhaCungCap nccB;
    private SanPham spLaptop;

    @BeforeEach
    void setUp() {
        danhGiaRepository.deleteAll();
        chiTietPoRepository.deleteAll();
        donMuaHangRepository.deleteAll();
        chiTietBaoGiaRepository.deleteAll();
        baoGiaRepository.deleteAll();
        nhatKyRepository.deleteAll();
        chiTietPrRepository.deleteAll();
        prRepository.deleteAll();
        sanPhamRepository.deleteAll();
        danhMucRepository.deleteAll();
        nccRepository.deleteAll();
        hanMucRepository.deleteAll();
        nguoiDungRepository.deleteAll();
        vaiTroRepository.deleteAll();

        VaiTro rAdmin = vaiTroRepository.save(new VaiTro("ADMIN", "Quản trị viên", ""));
        VaiTro rReq = vaiTroRepository.save(new VaiTro("NHAN_VIEN_YEU_CAU", "Nhân viên", ""));
        VaiTro rTp = vaiTroRepository.save(new VaiTro("TRUONG_PHONG", "Trưởng phòng", ""));
        VaiTro rGd = vaiTroRepository.save(new VaiTro("GIAM_DOC", "Giám đốc", ""));
        VaiTro rMh = vaiTroRepository.save(new VaiTro("NHAN_VIEN_MUA_HANG", "Mua hàng", ""));

        adminUser = saveUser("admin", "123456", "Admin", "Phòng CNTT", true, Set.of(rAdmin));
        reqIt = saveUser("nv_it", "123456", "NV IT", "Phòng CNTT", true, Set.of(rReq));
        tpIt = saveUser("tp_it", "123456", "TP IT", "Phòng CNTT", true, Set.of(rTp));
        tpHr = saveUser("tp_hr", "123456", "TP HR", "Phòng Nhân sự", true, Set.of(rTp));
        giamDoc = saveUser("gd", "123456", "Giám Đốc", "Ban Giám Đốc", true, Set.of(rGd));
        purchaser = saveUser("mh_1", "123456", "NV Mua hàng", "Phòng Mua sắm", true, Set.of(rMh));
        lockedUser = saveUser("locked", "123456", "Bị khóa", "Phòng CNTT", false, Set.of(rReq));

        // Hạn mức: TP CNTT <= 50tr, Giám đốc <= 500tr
        HanMucPheDuyet hmIt = new HanMucPheDuyet();
        hmIt.setVaiTro(rTp);
        hmIt.setPhongBan("Phòng CNTT");
        hmIt.setSoTienToiThieu(BigDecimal.ZERO);
        hmIt.setSoTienToiDa(new BigDecimal("50000000"));
        hanMucRepository.save(hmIt);

        HanMucPheDuyet hmGd = new HanMucPheDuyet();
        hmGd.setVaiTro(rGd);
        hmGd.setSoTienToiThieu(new BigDecimal("50000001"));
        hmGd.setSoTienToiDa(new BigDecimal("500000000"));
        hanMucRepository.save(hmGd);

        DanhMucHang dm = new DanhMucHang();
        dm.setTenDanhMuc("Thiết bị CNTT");
        dm = danhMucRepository.save(dm);

        spLaptop = sanPhamRepository.save(new SanPham("Laptop Dell", "Chiếc", dm));

        nccA = new NhaCungCap();
        nccA.setTenNhaCungCap("NCC An Phát");
        nccA.setMaSoThue("0101111111");
        nccA = nccRepository.save(nccA);

        nccB = new NhaCungCap();
        nccB.setTenNhaCungCap("NCC Phúc Anh");
        nccB.setMaSoThue("0102222222");
        nccB = nccRepository.save(nccB);
    }

    private NguoiDung saveUser(String u, String p, String name, String dept, boolean active, Set<VaiTro> roles) {
        NguoiDung nd = new NguoiDung();
        nd.setTenDangNhap(u);
        nd.setMatKhau(p);
        nd.setHoVaTen(name);
        nd.setPhongBan(dept);
        nd.setTrangThai(active);
        nd.setVaiTros(roles);
        return nguoiDungRepository.save(nd);
    }

    @Test
    void test1_authAndAccountLocking() throws Exception {
        // Login đúng
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("tenDangNhap", "nv_it", "matKhau", "123456"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tenDangNhap").value("nv_it"));

        // Sai mật khẩu -> 400
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("tenDangNhap", "nv_it", "matKhau", "wrong"))))
                .andExpect(status().isBadRequest());

        // Tài khoản bị khóa -> 400
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("tenDangNhap", "locked", "matKhau", "123456"))))
                .andExpect(status().isBadRequest());
    }

    @Test
    void test2_prValidationCrossDepartmentApprovalAndDynamicLimits() throws Exception {
        // 1. Chặn tạo PR thiếu tiêu đề hoặc đơn giá <= 0
        mockMvc.perform(post("/api/yeu-cau-mua-sam")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "tieuDe", "   ",
                                "maNguoiDung", reqIt.getMaNguoiDung(),
                                "chiTietList", List.of(Map.of("maSanPham", spLaptop.getMaSanPham(), "soLuong", 1, "donGiaDuKien", 10000000))
                        ))))
                .andExpect(status().isBadRequest());

        mockMvc.perform(post("/api/yeu-cau-mua-sam")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "tieuDe", "PR giá 0",
                                "maNguoiDung", reqIt.getMaNguoiDung(),
                                "chiTietList", List.of(Map.of("maSanPham", spLaptop.getMaSanPham(), "soLuong", 1, "donGiaDuKien", 0))
                        ))))
                .andExpect(status().isBadRequest());

        // 2. Tạo PR 30tr (trong hạn mức 50tr của TP CNTT)
        MvcResult pr30Res = mockMvc.perform(post("/api/yeu-cau-mua-sam")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "tieuDe", "Mua 2 Laptop 30tr",
                                "maNguoiDung", reqIt.getMaNguoiDung(),
                                "chiTietList", List.of(Map.of("maSanPham", spLaptop.getMaSanPham(), "soLuong", 2, "donGiaDuKien", 15000000))
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        long pr30Id = objectMapper.readTree(pr30Res.getResponse().getContentAsString()).get("maYeuCau").asLong();

        // Nhân viên thường không được duyệt -> 403
        mockMvc.perform(post("/api/yeu-cau-mua-sam/" + pr30Id + "/phe-duyet")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("maNguoiDung", reqIt.getMaNguoiDung(), "quyetDinh", "PHE_DUYET"))))
                .andExpect(status().isForbidden());

        // Trưởng phòng Nhân sự KHÔNG được duyệt phiếu phòng CNTT -> 403
        mockMvc.perform(post("/api/yeu-cau-mua-sam/" + pr30Id + "/phe-duyet")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("maNguoiDung", tpHr.getMaNguoiDung(), "quyetDinh", "PHE_DUYET"))))
                .andExpect(status().isForbidden());

        // Giám đốc KHÔNG duyệt phiếu nằm trong hạn mức Trưởng phòng -> 400
        mockMvc.perform(post("/api/yeu-cau-mua-sam/" + pr30Id + "/phe-duyet")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("maNguoiDung", giamDoc.getMaNguoiDung(), "quyetDinh", "PHE_DUYET"))))
                .andExpect(status().isBadRequest());

        // TP CNTT duyệt phiếu 30tr -> 200 DA_DUYET
        mockMvc.perform(post("/api/yeu-cau-mua-sam/" + pr30Id + "/phe-duyet")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("maNguoiDung", tpIt.getMaNguoiDung(), "quyetDinh", "PHE_DUYET"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.trangThai").value("DA_DUYET"));

        // Không được xóa PR đã duyệt -> 400
        mockMvc.perform(delete("/api/yeu-cau-mua-sam/" + pr30Id))
                .andExpect(status().isBadRequest());

        // 3. Tạo PR 100tr (vượt hạn mức TP 50tr) -> TP CNTT duyệt cấp 1 chuyển Giám đốc (CHO_DUYET_CAP_2), sau đó Giám đốc duyệt (DA_DUYET)
        MvcResult pr100Res = mockMvc.perform(post("/api/yeu-cau-mua-sam")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "tieuDe", "Mua Server 100tr",
                                "maNguoiDung", reqIt.getMaNguoiDung(),
                                "chiTietList", List.of(Map.of("maSanPham", spLaptop.getMaSanPham(), "soLuong", 5, "donGiaDuKien", 20000000))
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        long pr100Id = objectMapper.readTree(pr100Res.getResponse().getContentAsString()).get("maYeuCau").asLong();

        // Giám đốc chưa thể duyệt khi Trưởng phòng chưa duyệt cấp 1 -> 400
        mockMvc.perform(post("/api/yeu-cau-mua-sam/" + pr100Id + "/phe-duyet")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("maNguoiDung", giamDoc.getMaNguoiDung(), "quyetDinh", "PHE_DUYET"))))
                .andExpect(status().isBadRequest());

        // TP CNTT duyệt cấp 1 -> 200 CHO_DUYET_CAP_2
        mockMvc.perform(post("/api/yeu-cau-mua-sam/" + pr100Id + "/phe-duyet")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("maNguoiDung", tpIt.getMaNguoiDung(), "quyetDinh", "PHE_DUYET"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.trangThai").value("CHO_DUYET_CAP_2"));

        // TP CNTT không thể duyệt lại ở trạng thái CHO_DUYET_CAP_2 -> 403
        mockMvc.perform(post("/api/yeu-cau-mua-sam/" + pr100Id + "/phe-duyet")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("maNguoiDung", tpIt.getMaNguoiDung(), "quyetDinh", "PHE_DUYET"))))
                .andExpect(status().isForbidden());

        // Giám đốc duyệt cấp 2 -> 200 DA_DUYET
        mockMvc.perform(post("/api/yeu-cau-mua-sam/" + pr100Id + "/phe-duyet")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("maNguoiDung", giamDoc.getMaNguoiDung(), "quyetDinh", "PHE_DUYET"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.trangThai").value("DA_DUYET"));

        // 4. PR bị từ chối được phép xóa (khớp với nút Xóa trên UI)
        MvcResult prRejRes = mockMvc.perform(post("/api/yeu-cau-mua-sam")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "tieuDe", "PR sẽ bị từ chối",
                                "maNguoiDung", reqIt.getMaNguoiDung(),
                                "chiTietList", List.of(Map.of("maSanPham", spLaptop.getMaSanPham(), "soLuong", 1, "donGiaDuKien", 10000000))
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        long prRejId = objectMapper.readTree(prRejRes.getResponse().getContentAsString()).get("maYeuCau").asLong();

        mockMvc.perform(post("/api/yeu-cau-mua-sam/" + prRejId + "/phe-duyet")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("maNguoiDung", tpIt.getMaNguoiDung(), "quyetDinh", "TU_CHOI", "yKien", "Không cần thiết"))))
                .andExpect(status().isOk());

        mockMvc.perform(delete("/api/yeu-cau-mua-sam/" + prRejId))
                .andExpect(status().isOk());
    }

    @Test
    void test3_quotationPoLockReceivingEvaluationAndReportsAccuracy() throws Exception {
        // 1. Tạo & duyệt 2 PR: PR1 (30tr) sẽ mua thành công, PR2 (20tr) sẽ tạo PO rồi hủy để kiểm tra báo cáo
        long pr1Id = createAndApprovePr("Mua Laptop đợt 1", 2, 15000000);
        long pr2Id = createAndApprovePr("Mua Laptop đợt 2 (sẽ hủy)", 1, 20000000);

        // Chặn tạo báo giá lỗi giá <= 0 và đảm bảo KHÔNG tạo bản ghi rác trong DB
        mockMvc.perform(post("/api/bao-gia")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "maYeuCau", pr1Id,
                                "maNhaCungCap", nccA.getMaNhaCungCap(),
                                "maNguoiDung", purchaser.getMaNguoiDung(),
                                "chiTietList", List.of(Map.of("maSanPham", spLaptop.getMaSanPham(), "soLuong", 2, "donGiaChao", 0))
                        ))))
                .andExpect(status().isBadRequest());
        assertThat(baoGiaRepository.count()).isEqualTo(0);

        // Nhập báo giá NCC A (28tr) & NCC B (29tr) cho PR1
        MvcResult q1Res = mockMvc.perform(post("/api/bao-gia")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "maYeuCau", pr1Id,
                                "maNhaCungCap", nccA.getMaNhaCungCap(),
                                "maNguoiDung", purchaser.getMaNguoiDung(),
                                "chiTietList", List.of(Map.of("maSanPham", spLaptop.getMaSanPham(), "soLuong", 2, "donGiaChao", 14000000))
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        long q1Id = objectMapper.readTree(q1Res.getResponse().getContentAsString()).get("maBaoGia").asLong();

        // Chặn NCC A gửi trùng báo giá cho cùng PR1 -> 400
        mockMvc.perform(post("/api/bao-gia")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "maYeuCau", pr1Id,
                                "maNhaCungCap", nccA.getMaNhaCungCap(),
                                "maNguoiDung", purchaser.getMaNguoiDung(),
                                "chiTietList", List.of(Map.of("maSanPham", spLaptop.getMaSanPham(), "soLuong", 2, "donGiaChao", 13500000))
                        ))))
                .andExpect(status().isBadRequest());

        MvcResult q2Res = mockMvc.perform(post("/api/bao-gia")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "maYeuCau", pr1Id,
                                "maNhaCungCap", nccB.getMaNhaCungCap(),
                                "maNguoiDung", purchaser.getMaNguoiDung(),
                                "chiTietList", List.of(Map.of("maSanPham", spLaptop.getMaSanPham(), "soLuong", 2, "donGiaChao", 14500000))
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        long q2Id = objectMapper.readTree(q2Res.getResponse().getContentAsString()).get("maBaoGia").asLong();

        // Chọn NCC A, sau đó chưa lập PO nên VẪN cho đổi sang NCC B và quay lại NCC A
        mockMvc.perform(post("/api/bao-gia/" + q1Id + "/chon")).andExpect(status().isOk());
        mockMvc.perform(post("/api/bao-gia/" + q2Id + "/chon")).andExpect(status().isOk());
        mockMvc.perform(post("/api/bao-gia/" + q1Id + "/chon")).andExpect(status().isOk());

        // 2. Lập PO1 từ PR1 -> PR1 chuyển sang DANG_MUA; sau khi lập PO KHÔNG được sửa/xóa/đổi NCC nữa
        MvcResult po1Res = mockMvc.perform(post("/api/don-mua-hang")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("maYeuCau", pr1Id, "maNguoiDung", purchaser.getMaNguoiDung()))))
                .andExpect(status().isOk())
                .andReturn();
        long po1Id = objectMapper.readTree(po1Res.getResponse().getContentAsString()).get("maDonHang").asLong();

        assertThat(prRepository.findById(pr1Id).orElseThrow().getTrangThai()).isEqualTo("DANG_MUA");
        mockMvc.perform(post("/api/bao-gia/" + q2Id + "/chon")).andExpect(status().isBadRequest());
        mockMvc.perform(delete("/api/bao-gia/" + q1Id)).andExpect(status().isBadRequest());

        // Lấy chi tiết PO1 để test nghiệm thu
        MvcResult po1Detail = mockMvc.perform(get("/api/don-mua-hang/" + po1Id)).andExpect(status().isOk()).andReturn();
        long po1ItemId = objectMapper.readTree(po1Detail.getResponse().getContentAsString()).get("chiTietList").get(0).get("maChiTietDonHang").asLong();

        // Chặn nghiệm thu thẳng từ MOI_TAO -> 400
        mockMvc.perform(put("/api/don-mua-hang/" + po1Id + "/trang-thai")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "trangThai", "DA_NHAN_DU",
                                "chiTietList", List.of(Map.of("maChiTietDonHang", po1ItemId, "soLuongThucNhan", 2))
                        ))))
                .andExpect(status().isBadRequest());

        // Chặn đánh giá NCC khi PO chưa DA_NHAN_DU -> 400
        mockMvc.perform(post("/api/danh-gia")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "maNhaCungCap", nccA.getMaNhaCungCap(),
                                "maDonHang", po1Id,
                                "diemChatLuong", 9, "diemGiaCa", 8, "diemTienDo", 9
                        ))))
                .andExpect(status().isBadRequest());

        // Chuyển PO1: MOI_TAO -> DA_GUI_NCC -> DA_NHAN_DU (đủ 2 cái)
        mockMvc.perform(put("/api/don-mua-hang/" + po1Id + "/trang-thai")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("trangThai", "DA_GUI_NCC"))))
                .andExpect(status().isOk());

        // Chặn số lượng thực nhận vượt quá SL đặt mua -> 400
        mockMvc.perform(put("/api/don-mua-hang/" + po1Id + "/trang-thai")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "trangThai", "DA_NHAN_DU",
                                "chiTietList", List.of(Map.of("maChiTietDonHang", po1ItemId, "soLuongThucNhan", 5))
                        ))))
                .andExpect(status().isBadRequest());

        mockMvc.perform(put("/api/don-mua-hang/" + po1Id + "/trang-thai")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "trangThai", "DA_NHAN_DU",
                                "chiTietList", List.of(Map.of("maChiTietDonHang", po1ItemId, "soLuongThucNhan", 2))
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.trangThai").value("DA_NHAN_DU"));

        // PR1 tự động chuyển sang DA_HOAN_THANH
        assertThat(prRepository.findById(pr1Id).orElseThrow().getTrangThai()).isEqualTo("DA_HOAN_THANH");

        // Chặn đánh giá sai NCC trên PO1 -> 400
        mockMvc.perform(post("/api/danh-gia")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "maNhaCungCap", nccB.getMaNhaCungCap(),
                                "maDonHang", po1Id,
                                "diemChatLuong", 9, "diemGiaCa", 9, "diemTienDo", 9
                        ))))
                .andExpect(status().isBadRequest());

        // Đánh giá đúng NCC A trên PO1 -> 200, đánh giá trùng lần 2 -> 400
        mockMvc.perform(post("/api/danh-gia")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "maNhaCungCap", nccA.getMaNhaCungCap(),
                                "maDonHang", po1Id,
                                "diemChatLuong", 9, "diemGiaCa", 8, "diemTienDo", 10
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tongDiem").value(9.00));

        mockMvc.perform(post("/api/danh-gia")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "maNhaCungCap", nccA.getMaNhaCungCap(),
                                "maDonHang", po1Id,
                                "diemChatLuong", 5, "diemGiaCa", 5, "diemTienDo", 5
                        ))))
                .andExpect(status().isBadRequest());

        // 3. Lập PO2 cho PR2 rồi Hủy PO2 -> Kiểm tra Báo cáo KHÔNG cộng tiền PO2 đã hủy vào tongTienThucTe
        MvcResult qPr2Res = mockMvc.perform(post("/api/bao-gia")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "maYeuCau", pr2Id,
                                "maNhaCungCap", nccA.getMaNhaCungCap(),
                                "maNguoiDung", purchaser.getMaNguoiDung(),
                                "chiTietList", List.of(Map.of("maSanPham", spLaptop.getMaSanPham(), "soLuong", 1, "donGiaChao", 19000000))
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        long qPr2Id = objectMapper.readTree(qPr2Res.getResponse().getContentAsString()).get("maBaoGia").asLong();
        mockMvc.perform(post("/api/bao-gia/" + qPr2Id + "/chon")).andExpect(status().isOk());

        MvcResult po2Res = mockMvc.perform(post("/api/don-mua-hang")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("maYeuCau", pr2Id, "maNguoiDung", purchaser.getMaNguoiDung()))))
                .andExpect(status().isOk())
                .andReturn();
        long po2Id = objectMapper.readTree(po2Res.getResponse().getContentAsString()).get("maDonHang").asLong();

        mockMvc.perform(put("/api/don-mua-hang/" + po2Id + "/trang-thai")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("trangThai", "DA_HUY"))))
                .andExpect(status().isOk());

        // Báo cáo thống kê: tongTienThucTe chỉ tính PO1 (28tr), KHÔNG tính PO2 đã hủy (19tr)
        // Khi PO2 bị hủy, PR2 tự động quay về DA_CHON_NCC (vẫn nằm trong nhóm DANG_MUA của báo cáo)
        MvcResult reportRes = mockMvc.perform(get("/api/bao-cao/thong-ke"))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode report = objectMapper.readTree(reportRes.getResponse().getContentAsString(StandardCharsets.UTF_8));
        assertThat(report.get("tongTienThucTe").decimalValue()).isEqualByComparingTo(new BigDecimal("28000000"));
        assertThat(report.get("prTheoTrangThai").get("DANG_MUA").asInt()).isEqualTo(1);
        assertThat(report.get("prTheoTrangThai").get("DA_HOAN_THANH").asInt()).isEqualTo(1);

        // Validate khoảng ngày sai (tuNgay > denNgay) -> 400
        mockMvc.perform(get("/api/bao-cao/thong-ke?tuNgay=2026-12-31&denNgay=2026-01-01"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void test4_allPrBranches_rejectResubmit_deleteDraftPo_cancelPoReorder_andDeptFilter() throws Exception {
        // 1. Tạo PR của phòng CNTT
        MvcResult prRes = mockMvc.perform(post("/api/yeu-cau-mua-sam")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "tieuDe", "PR kiểm thử mọi nhánh",
                                "maNguoiDung", reqIt.getMaNguoiDung(),
                                "chiTietList", List.of(Map.of("maSanPham", spLaptop.getMaSanPham(), "soLuong", 1, "donGiaDuKien", 25000000))
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        long prId = objectMapper.readTree(prRes.getResponse().getContentAsString()).get("maYeuCau").asLong();

        // Lọc theo phòng ban: Phòng Nhân sự không thấy phiếu của Phòng CNTT
        mockMvc.perform(get("/api/yeu-cau-mua-sam").param("phongBan", "Phòng Nhân sự"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
        mockMvc.perform(get("/api/yeu-cau-mua-sam").param("phongBan", "Phòng CNTT"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1));

        // 2. Nhánh Từ chối -> Sửa -> Tự quay về CHO_DUYET -> Duyệt lại
        mockMvc.perform(post("/api/yeu-cau-mua-sam/" + prId + "/phe-duyet")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("maNguoiDung", tpIt.getMaNguoiDung(), "quyetDinh", "TU_CHOI", "yKien", "Sửa lại giá"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.trangThai").value("TU_CHOI"));

        mockMvc.perform(put("/api/yeu-cau-mua-sam/" + prId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "tieuDe", "PR đã sửa giá",
                                "chiTietList", List.of(Map.of("maSanPham", spLaptop.getMaSanPham(), "soLuong", 1, "donGiaDuKien", 20000000))
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.trangThai").value("CHO_DUYET"));

        // Trưởng phòng Nhân sự vẫn bị chặn duyệt phiếu đã sửa của phòng CNTT -> 403
        mockMvc.perform(post("/api/yeu-cau-mua-sam/" + prId + "/phe-duyet")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("maNguoiDung", tpHr.getMaNguoiDung(), "quyetDinh", "PHE_DUYET"))))
                .andExpect(status().isForbidden());

        // TP CNTT duyệt lại -> DA_DUYET
        mockMvc.perform(post("/api/yeu-cau-mua-sam/" + prId + "/phe-duyet")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("maNguoiDung", tpIt.getMaNguoiDung(), "quyetDinh", "PHE_DUYET"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.trangThai").value("DA_DUYET"));

        // Nhập 2 báo giá (NCC A & NCC B) và chọn NCC A
        long qAId = objectMapper.readTree(mockMvc.perform(post("/api/bao-gia")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "maYeuCau", prId, "maNhaCungCap", nccA.getMaNhaCungCap(), "maNguoiDung", purchaser.getMaNguoiDung(),
                                "chiTietList", List.of(Map.of("maSanPham", spLaptop.getMaSanPham(), "soLuong", 1, "donGiaChao", 19000000))
                        )))).andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("maBaoGia").asLong();

        long qBId = objectMapper.readTree(mockMvc.perform(post("/api/bao-gia")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "maYeuCau", prId, "maNhaCungCap", nccB.getMaNhaCungCap(), "maNguoiDung", purchaser.getMaNguoiDung(),
                                "chiTietList", List.of(Map.of("maSanPham", spLaptop.getMaSanPham(), "soLuong", 1, "donGiaChao", 19500000))
                        )))).andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("maBaoGia").asLong();

        mockMvc.perform(post("/api/bao-gia/" + qAId + "/chon")).andExpect(status().isOk());

        // 3. Nhánh Lập PO nháp -> Xóa PO nháp -> PR quay về DA_CHON_NCC -> Lập lại PO không trùng mã
        JsonNode draftPo = objectMapper.readTree(mockMvc.perform(post("/api/don-mua-hang")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("maYeuCau", prId, "maNguoiDung", purchaser.getMaNguoiDung()))))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        long draftPoId = draftPo.get("maDonHang").asLong();
        assertThat(prRepository.findById(prId).orElseThrow().getTrangThai()).isEqualTo("DANG_MUA");

        mockMvc.perform(delete("/api/don-mua-hang/" + draftPoId)).andExpect(status().isOk());
        assertThat(prRepository.findById(prId).orElseThrow().getTrangThai()).isEqualTo("DA_CHON_NCC");

        // 4. Nhánh Lập PO mới -> Gửi NCC -> Hủy PO (DA_HUY) -> PR quay về DA_CHON_NCC -> Đổi sang NCC B -> Lập PO thay thế thành công
        long po2Id = objectMapper.readTree(mockMvc.perform(post("/api/don-mua-hang")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("maYeuCau", prId, "maNguoiDung", purchaser.getMaNguoiDung()))))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("maDonHang").asLong();

        mockMvc.perform(put("/api/don-mua-hang/" + po2Id + "/trang-thai")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("trangThai", "DA_GUI_NCC"))))
                .andExpect(status().isOk());

        mockMvc.perform(put("/api/don-mua-hang/" + po2Id + "/trang-thai")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("trangThai", "DA_HUY"))))
                .andExpect(status().isOk());

        assertThat(prRepository.findById(prId).orElseThrow().getTrangThai()).isEqualTo("DA_CHON_NCC");

        // Sau khi hủy PO2, được phép đổi sang NCC B và lập PO3 thay thế
        mockMvc.perform(post("/api/bao-gia/" + qBId + "/chon")).andExpect(status().isOk());
        mockMvc.perform(post("/api/don-mua-hang")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("maYeuCau", prId, "maNguoiDung", purchaser.getMaNguoiDung()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.nhaCungCap.maNhaCungCap").value(nccB.getMaNhaCungCap()));
    }

    @Test
    void rbacAccessControlForAdminAndApprovalLimitApis() throws Exception {
        // 1. Không có header X-User-Id -> 401 Unauthorized
        mockMvc.perform(get("/api/han-muc"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/nguoi-dung"))
                .andExpect(status().isUnauthorized());

        // 2. Tài khoản bị khóa -> 401 Unauthorized
        mockMvc.perform(get("/api/han-muc")
                        .header("X-User-Id", lockedUser.getMaNguoiDung()))
                .andExpect(status().isUnauthorized());

        // 3. Nhân viên (NHAN_VIEN_YEU_CAU) gọi GET/POST /api/han-muc và GET /api/nguoi-dung -> 403 Forbidden
        mockMvc.perform(get("/api/han-muc")
                        .header("X-User-Id", reqIt.getMaNguoiDung()))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/han-muc")
                        .header("X-User-Id", reqIt.getMaNguoiDung())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "phongBan", "Phòng Kế toán",
                                "maVaiTro", "TRUONG_PHONG",
                                "soTienToiThieu", 0,
                                "soTienToiDa", 10000000
                        ))))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/nguoi-dung")
                        .header("X-User-Id", reqIt.getMaNguoiDung()))
                .andExpect(status().isForbidden());

        // 4. Trưởng phòng (TRUONG_PHONG) được xem GET /api/han-muc (200), nhưng không được POST /api/han-muc hay GET /api/nguoi-dung (403)
        mockMvc.perform(get("/api/han-muc")
                        .header("X-User-Id", tpIt.getMaNguoiDung()))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/han-muc")
                        .header("X-User-Id", tpIt.getMaNguoiDung())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "phongBan", "Phòng Kế toán",
                                "maVaiTro", "TRUONG_PHONG",
                                "soTienToiThieu", 0,
                                "soTienToiDa", 10000000
                        ))))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/nguoi-dung")
                        .header("X-User-Id", tpIt.getMaNguoiDung()))
                .andExpect(status().isForbidden());

        // 5. ADMIN được phép truy cập đầy đủ cả /api/han-muc và /api/nguoi-dung -> 200 OK
        mockMvc.perform(get("/api/han-muc")
                        .header("X-User-Id", adminUser.getMaNguoiDung()))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/nguoi-dung")
                        .header("X-User-Id", adminUser.getMaNguoiDung()))
                .andExpect(status().isOk());
    }

    private long createAndApprovePr(String title, int qty, long unitPrice) throws Exception {
        MvcResult prRes = mockMvc.perform(post("/api/yeu-cau-mua-sam")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "tieuDe", title,
                                "maNguoiDung", reqIt.getMaNguoiDung(),
                                "chiTietList", List.of(Map.of("maSanPham", spLaptop.getMaSanPham(), "soLuong", qty, "donGiaDuKien", unitPrice))
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        long prId = objectMapper.readTree(prRes.getResponse().getContentAsString()).get("maYeuCau").asLong();

        mockMvc.perform(post("/api/yeu-cau-mua-sam/" + prId + "/phe-duyet")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("maNguoiDung", tpIt.getMaNguoiDung(), "quyetDinh", "PHE_DUYET"))))
                .andExpect(status().isOk());
        return prId;
    }
}
