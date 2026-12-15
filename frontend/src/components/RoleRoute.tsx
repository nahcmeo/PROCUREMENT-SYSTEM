import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { hasRouteAccess } from '../config/routePermissions';

interface RoleRouteProps {
  allowedRoles: string[];
  defaultRoute: string;
  children: React.ReactNode;
}

export const RoleRoute: React.FC<RoleRouteProps> = ({
  allowedRoles,
  defaultRoute,
  children,
}) => {
  const { currentUser } = useAuth();
  const userRoles = currentUser?.vaiTros?.map((v) => v.maVaiTro) || [];

  if (!hasRouteAccess(userRoles, allowedRoles)) {
    return <Navigate to={defaultRoute} replace />;
  }

  return <>{children}</>;
};
