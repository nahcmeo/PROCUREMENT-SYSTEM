package com.example.hethongmuasamnoibo.controller;

import com.example.hethongmuasamnoibo.entity.HanMucPheDuyet;
import com.example.hethongmuasamnoibo.entity.VaiTro;
import com.example.hethongmuasamnoibo.repository.HanMucPheDuyetRepository;
import com.example.hethongmuasamnoibo.repository.VaiTroRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@RestController
@RequestMapping("/api/han-muc")
public class HanMucController {

    @Autowired
    private HanMucPheDuyetRepository hanMucPheDuyetRepository;

    @Autowired
    private VaiTroRepository vaiTroRepository;

    @GetMapping
    public ResponseEntity<List<HanMucPheDuyet>> getAll() {
        return ResponseEntity.ok(hanMucPheDuyetRepository.findAll());
    }

    @PostMapping
    public ResponseEntity<?> create(@RequestBody Map<String, Object> req) {
        if (!req.containsKey("soTienToiDa") || !req.containsKey("phongBan")) {
            return ResponseEntity.badRequest().body("Vui lòng nhập phòng ban và số tiền tối đa");
        }
        String phongBan = req.get("phongBan") != null ? req.get("phongBan").toString().trim() : "";
        if (phongBan.isEmpty()) {
            return ResponseEntity.badRequest().body("Tên phòng ban không được để trống");
        }

        String maVaiTro = req.get("maVaiTro") != null ? req.get("maVaiTro").toString().trim() : "TRUONG_PHONG";
        VaiTro vaiTro = vaiTroRepository.findById(maVaiTro).orElse(null);
        if (vaiTro == null) {
            return ResponseEntity.badRequest().body("Vai trò không tồn tại");
        }

        boolean exists = hanMucPheDuyetRepository.findAll().stream()
                .anyMatch(h -> h.getVaiTro() != null
                        && maVaiTro.equalsIgnoreCase(h.getVaiTro().getMaVaiTro())
                        && h.getPhongBan() != null
                        && phongBan.equalsIgnoreCase(h.getPhongBan().trim()));
        if (exists) {
            return ResponseEntity.badRequest().body("Phòng ban này đã có cấu hình hạn mức");
        }

        try {
            BigDecimal min = req.get("soTienToiThieu") != null
                    ? new BigDecimal(req.get("soTienToiThieu").toString())
                    : BigDecimal.ZERO;
            BigDecimal max = new BigDecimal(req.get("soTienToiDa").toString());

            if (min.compareTo(BigDecimal.ZERO) < 0 || max.compareTo(BigDecimal.ZERO) <= 0) {
                return ResponseEntity.badRequest().body("Số tiền phải là số dương lớn hơn 0");
            }
            if (max.compareTo(min) < 0) {
                return ResponseEntity.badRequest().body("Số tiền tối đa phải lớn hơn hoặc bằng số tiền tối thiểu");
            }

            HanMucPheDuyet hm = new HanMucPheDuyet();
            hm.setVaiTro(vaiTro);
            hm.setPhongBan(phongBan);
            hm.setSoTienToiThieu(min);
            hm.setSoTienToiDa(max);
            return ResponseEntity.ok(hanMucPheDuyetRepository.save(hm));
        } catch (NumberFormatException e) {
            return ResponseEntity.badRequest().body("Định dạng số tiền không hợp lệ");
        }
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> delete(@PathVariable Long id) {
        if (!hanMucPheDuyetRepository.existsById(id)) {
            return ResponseEntity.notFound().build();
        }
        hanMucPheDuyetRepository.deleteById(id);
        return ResponseEntity.ok("Đã xóa hạn mức");
    }

    @PutMapping("/{id}")
    public ResponseEntity<?> update(@PathVariable Long id, @RequestBody Map<String, Object> req) {
        Optional<HanMucPheDuyet> opt = hanMucPheDuyetRepository.findById(id);
        if (opt.isEmpty()) return ResponseEntity.notFound().build();

        HanMucPheDuyet hm = opt.get();

        if (!req.containsKey("soTienToiDa")) {
            return ResponseEntity.badRequest().body("Vui lòng nhập số tiền tối đa");
        }

        try {
            BigDecimal min = req.get("soTienToiThieu") != null 
                    ? new BigDecimal(req.get("soTienToiThieu").toString()) 
                    : hm.getSoTienToiThieu();
            BigDecimal max = new BigDecimal(req.get("soTienToiDa").toString());

            if (min.compareTo(BigDecimal.ZERO) < 0 || max.compareTo(BigDecimal.ZERO) <= 0) {
                return ResponseEntity.badRequest().body("Số tiền phải là số dương lớn hơn 0");
            }

            if (max.compareTo(min) < 0) {
                return ResponseEntity.badRequest().body("Số tiền tối đa phải lớn hơn hoặc bằng số tiền tối thiểu");
            }

            hm.setSoTienToiThieu(min);
            hm.setSoTienToiDa(max);

            return ResponseEntity.ok(hanMucPheDuyetRepository.save(hm));
        } catch (NumberFormatException e) {
            return ResponseEntity.badRequest().body("Định dạng số tiền không hợp lệ");
        }
    }
}
