package com.example.hethongmuasamnoibo.config;

import com.example.hethongmuasamnoibo.entity.NguoiDung;
import com.example.hethongmuasamnoibo.entity.VaiTro;
import com.example.hethongmuasamnoibo.repository.NguoiDungRepository;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

import java.io.IOException;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

@Component
public class RoleAuthInterceptor implements HandlerInterceptor {

    private final NguoiDungRepository nguoiDungRepository;

    public RoleAuthInterceptor(NguoiDungRepository nguoiDungRepository) {
        this.nguoiDungRepository = nguoiDungRepository;
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) throws Exception {
        if ("OPTIONS".equalsIgnoreCase(request.getMethod())) {
            return true;
        }

        String userIdHeader = request.getHeader("X-User-Id");
        if (userIdHeader == null || userIdHeader.trim().isEmpty()) {
            writeJsonError(response, HttpServletResponse.SC_UNAUTHORIZED, "Vui lòng đăng nhập để tiếp tục");
            return false;
        }

        Long userId;
        try {
            userId = Long.parseLong(userIdHeader.trim());
        } catch (NumberFormatException e) {
            writeJsonError(response, HttpServletResponse.SC_UNAUTHORIZED, "Thông tin xác thực không hợp lệ");
            return false;
        }

        Optional<NguoiDung> userOpt = nguoiDungRepository.findById(userId);
        if (userOpt.isEmpty() || Boolean.FALSE.equals(userOpt.get().getTrangThai())) {
            writeJsonError(response, HttpServletResponse.SC_UNAUTHORIZED, "Tài khoản không tồn tại hoặc đã bị khóa");
            return false;
        }

        Set<String> roles = userOpt.get().getVaiTros().stream()
                .map(VaiTro::getMaVaiTro)
                .collect(Collectors.toSet());

        String uri = request.getRequestURI();
        String method = request.getMethod();

        if (uri.startsWith("/api/nguoi-dung")) {
            if (!roles.contains("ADMIN")) {
                writeJsonError(response, HttpServletResponse.SC_FORBIDDEN, "Bạn không có quyền thực hiện thao tác này");
                return false;
            }
        } else if (uri.startsWith("/api/han-muc")) {
            if ("GET".equalsIgnoreCase(method)) {
                boolean canRead = roles.contains("ADMIN") || roles.contains("TRUONG_PHONG") || roles.contains("GIAM_DOC");
                if (!canRead) {
                    writeJsonError(response, HttpServletResponse.SC_FORBIDDEN, "Bạn không có quyền thực hiện thao tác này");
                    return false;
                }
            } else {
                if (!roles.contains("ADMIN")) {
                    writeJsonError(response, HttpServletResponse.SC_FORBIDDEN, "Bạn không có quyền thực hiện thao tác này");
                    return false;
                }
            }
        }

        return true;
    }

    private void writeJsonError(HttpServletResponse response, int status, String message) throws IOException {
        response.setStatus(status);
        response.setCharacterEncoding("UTF-8");
        response.setContentType("application/json;charset=UTF-8");
        String escaped = message.replace("\"", "\\\"");
        response.getWriter().write("{\"message\":\"" + escaped + "\"}");
    }
}
