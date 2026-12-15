export const ROUTE_PERMISSIONS: Record<string, string[]> = {
  '/yeu-cau-mua-sam': ['NHAN_VIEN_YEU_CAU', 'TRUONG_PHONG', 'GIAM_DOC', 'NHAN_VIEN_MUA_HANG', 'ADMIN'],
  '/phe-duyet': ['TRUONG_PHONG', 'GIAM_DOC', 'ADMIN'],
  '/bao-cao': ['NHAN_VIEN_MUA_HANG', 'TRUONG_PHONG', 'GIAM_DOC', 'ADMIN'],
  '/nha-cung-cap': ['NHAN_VIEN_MUA_HANG', 'ADMIN'],
  '/bao-gia': ['NHAN_VIEN_MUA_HANG', 'ADMIN'],
  '/so-sanh-bao-gia': ['NHAN_VIEN_MUA_HANG', 'TRUONG_PHONG', 'GIAM_DOC', 'ADMIN'],
  '/don-mua-hang': ['NHAN_VIEN_MUA_HANG', 'ADMIN'],
  '/xep-hang-ncc': ['NHAN_VIEN_MUA_HANG', 'TRUONG_PHONG', 'GIAM_DOC', 'NHAN_VIEN_YEU_CAU', 'ADMIN'],
  '/tai-khoan': ['ADMIN'],
  '/han-muc': ['ADMIN'],
  '/danh-muc-san-pham': ['ADMIN', 'NHAN_VIEN_MUA_HANG'],
};

export const hasRouteAccess = (userRoles: string[], allowedRoles: string[]): boolean => {
  if (!allowedRoles || allowedRoles.length === 0) return true;
  return allowedRoles.some((role) => userRoles.includes(role));
};
