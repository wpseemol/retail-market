import { Navigate, Route, Routes } from "react-router-dom";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { DashboardLayout } from "./layouts/DashboardLayout";
import { LoginPage } from "./pages/auth";
import { HomePage, RolePage } from "./pages/overview";
import { NotificationsPage, ProfilePage } from "./pages/account";
import { OrderDetailPage, OrdersPage } from "./pages/orders";
import {
  BrandCreatePage,
  BrandEditPage,
  BrandShowcasePage,
  BrandsPage,
  CategoriesPage,
  CategoryCreatePage,
  CategoryEditPage,
  ProductCreatePage,
  ProductEditPage,
  ProductsPage,
} from "./pages/catalog";
import { StoreCreatePage, StoreDesignPage, StoreEditPage, StoresPage } from "./pages/stores";
import { UserEditPage, UsersPage } from "./pages/access";
import {
  ReviewsModerationPage,
  SellerApplicationsPage,
  SupportInboxPage,
  SupportInboxTicketPage,
  SupportSettingsPage,
  SupportTicketPage,
  SupportTicketsPage,
} from "./pages/support";
import { StoreChatsPage } from "./pages/chats";
import { HomeContentPage, SeoSettingsPage } from "./pages/marketing";
import { FaqPageEditor, PrivacyPageEditor, TermsPageEditor } from "./pages/content";
import {
  AnalyticsSettingsPage,
  BackupSettingsPage,
  EmailProviderSettingsPage,
  FooterSettingsPage,
  HeaderSettingsPage,
  HistorySettingsPage,
  HomeSettingsPage,
  IdentitySettingsPage,
  KycSettingsPage,
  PaymentSettingsPage,
  PixelsSettingsPage,
  RecaptchaSettingsPage,
  ShippingSettingsPage,
  ShopSettingsPage,
  SiteSettingsLayout,
  SmsGatewaySettingsPage,
  SocialLoginSettingsPage,
  SocialShareSettingsPage,
  WhatsAppGatewaySettingsPage,
} from "./pages/system/settings";
import { useAuthStore } from "./store/auth";
import type { StaffRole } from "./lib/api";
import {
  BRAND_SHOWCASE_ROLES,
  CONTENT_PAGE_ROLES,
  HOME_CONTENT_ROLES,
  NOTIFICATION_ROLES,
  ORDER_ROLES,
  OVERVIEW_ROLES,
  PRODUCT_ROLES,
  REVIEW_ROLES,
  SELLER_APPLICATION_ROLES,
  SEO_ROLES,
  STAFF_MANAGEMENT_ROLES,
  STORE_MANAGE_ROLES,
  STORE_EDIT_ROLES,
  STORE_ROLES,
  STORE_CHAT_ROLES,
  SUPPORT_INBOX_ROLES,
  SUPPORT_REQUEST_ROLES,
  SUPPORT_SETTINGS_ROLES,
  SYSTEM_SETTINGS_ROLES,
  TAXONOMY_MANAGE_ROLES,
  TAXONOMY_VIEW_ROLES,
  WORKSPACE_ROLES,
} from "./lib/rbac";

const ROLE_HOME: Record<StaffRole, string> = {
  super_admin: "/super-admin",
  admin: "/admin",
  moderator: "/moderator",
  vendor: "/vendor",
};

function RoleHomeRedirect() {
  const user = useAuthStore((state) => state.user);
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={ROLE_HOME[user.role]} replace />;
}

function OverviewGate() {
  const user = useAuthStore((state) => state.user);
  if (!user) return <Navigate to="/login" replace />;
  if (OVERVIEW_ROLES.includes(user.role)) {
    return <HomePage />;
  }
  return <Navigate to={ROLE_HOME[user.role]} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<DashboardLayout />}>
          <Route index element={<OverviewGate />} />
          <Route path="profile" element={<ProfilePage />} />

          <Route element={<ProtectedRoute roles={NOTIFICATION_ROLES} />}>
            <Route path="notifications" element={<NotificationsPage />} />
          </Route>

          <Route element={<ProtectedRoute roles={ORDER_ROLES} />}>
            <Route path="orders" element={<OrdersPage />} />
            <Route path="orders/:id" element={<OrderDetailPage />} />
          </Route>

          <Route element={<ProtectedRoute roles={REVIEW_ROLES} />}>
            <Route path="support/reviews" element={<ReviewsModerationPage />} />
            <Route path="reviews" element={<Navigate to="/support/reviews" replace />} />
          </Route>

          <Route element={<ProtectedRoute roles={SUPPORT_REQUEST_ROLES} />}>
            <Route path="support/tickets" element={<SupportTicketsPage />} />
            <Route path="support/tickets/:id" element={<SupportTicketPage />} />
          </Route>

          <Route element={<ProtectedRoute roles={STORE_CHAT_ROLES} />}>
            <Route path="chats" element={<StoreChatsPage />} />
          </Route>

          <Route element={<ProtectedRoute roles={SUPPORT_INBOX_ROLES} />}>
            <Route path="support/inbox" element={<SupportInboxPage />} />
            <Route path="support/inbox/:id" element={<SupportInboxTicketPage />} />
          </Route>

          <Route element={<ProtectedRoute roles={SUPPORT_SETTINGS_ROLES} />}>
            <Route path="support/settings" element={<SupportSettingsPage />} />
          </Route>

          <Route element={<ProtectedRoute roles={SELLER_APPLICATION_ROLES} />}>
            <Route path="support/seller-applications" element={<SellerApplicationsPage />} />
          </Route>

          <Route element={<ProtectedRoute roles={SEO_ROLES} />}>
            <Route path="seo" element={<SeoSettingsPage />} />
          </Route>

          <Route element={<ProtectedRoute roles={CONTENT_PAGE_ROLES} />}>
            <Route path="content/faq" element={<FaqPageEditor />} />
            <Route path="content/terms" element={<TermsPageEditor />} />
            <Route path="content/privacy" element={<PrivacyPageEditor />} />
          </Route>

          <Route element={<ProtectedRoute roles={HOME_CONTENT_ROLES} />}>
            <Route path="content/home" element={<HomeContentPage />} />
          </Route>

          <Route element={<ProtectedRoute roles={STAFF_MANAGEMENT_ROLES} />}>
            <Route path="users" element={<UsersPage />} />
            <Route path="users/:id" element={<UserEditPage />} />
          </Route>

          <Route element={<ProtectedRoute roles={SYSTEM_SETTINGS_ROLES} />}>
            <Route path="settings" element={<SiteSettingsLayout />}>
              <Route index element={<Navigate to="identity" replace />} />
              <Route path="identity" element={<IdentitySettingsPage />} />
              <Route path="header" element={<HeaderSettingsPage />} />
              <Route path="footer" element={<FooterSettingsPage />} />
              <Route path="home" element={<HomeSettingsPage />} />
              <Route path="shop" element={<ShopSettingsPage />} />
              <Route path="social" element={<SocialShareSettingsPage />} />
              <Route path="social-login" element={<SocialLoginSettingsPage />} />
              <Route path="sms" element={<SmsGatewaySettingsPage />} />
              <Route path="whatsapp" element={<WhatsAppGatewaySettingsPage />} />
              <Route path="email" element={<EmailProviderSettingsPage />} />
              <Route path="payment" element={<PaymentSettingsPage />} />
              <Route path="shipping" element={<ShippingSettingsPage />} />
              <Route path="recaptcha" element={<RecaptchaSettingsPage />} />
              <Route path="kyc" element={<KycSettingsPage />} />
              <Route path="analytics" element={<AnalyticsSettingsPage />} />
              <Route path="pixels" element={<PixelsSettingsPage />} />
              <Route path="history" element={<HistorySettingsPage />} />
              <Route path="backups" element={<BackupSettingsPage />} />
              <Route path="*" element={<Navigate to="identity" replace />} />
            </Route>
          </Route>

          <Route element={<ProtectedRoute roles={STORE_ROLES} />}>
            <Route path="stores" element={<StoresPage />} />
            <Route path="stores/:slug/design" element={<StoreDesignPage />} />
            <Route path="shops" element={<StoresPage />} />
          </Route>

          <Route element={<ProtectedRoute roles={STORE_MANAGE_ROLES} />}>
            <Route path="stores/new" element={<StoreCreatePage />} />
            <Route path="shops/new" element={<StoreCreatePage />} />
          </Route>

          <Route element={<ProtectedRoute roles={STORE_EDIT_ROLES} />}>
            <Route path="stores/:slug" element={<StoreEditPage />} />
            <Route path="shops/:slug" element={<StoreEditPage />} />
          </Route>

          <Route element={<ProtectedRoute roles={BRAND_SHOWCASE_ROLES} />}>
            <Route path="brands/:id/showcase" element={<BrandShowcasePage />} />
          </Route>

          <Route element={<ProtectedRoute roles={PRODUCT_ROLES} />}>
            <Route path="products" element={<ProductsPage />} />
            <Route path="products/new" element={<ProductCreatePage />} />
            <Route path="products/:id" element={<ProductEditPage />} />
          </Route>

          <Route element={<ProtectedRoute roles={TAXONOMY_VIEW_ROLES} />}>
            <Route path="categories" element={<CategoriesPage />} />
            <Route path="brands" element={<BrandsPage />} />
          </Route>

          <Route element={<ProtectedRoute roles={TAXONOMY_MANAGE_ROLES} />}>
            <Route path="categories/new" element={<CategoryCreatePage />} />
            <Route path="categories/:id" element={<CategoryEditPage />} />
            <Route path="brands/new" element={<BrandCreatePage />} />
            <Route path="brands/:id" element={<BrandEditPage />} />
          </Route>

          <Route element={<ProtectedRoute roles={WORKSPACE_ROLES.super_admin} />}>
            <Route
              path="super-admin"
              element={<RolePage role="Super Admin" />}
            />
          </Route>

          <Route element={<ProtectedRoute roles={WORKSPACE_ROLES.admin} />}>
            <Route path="admin" element={<RolePage role="Admin" />} />
          </Route>

          <Route element={<ProtectedRoute roles={WORKSPACE_ROLES.moderator} />}>
            <Route path="moderator" element={<RolePage role="Moderator" />} />
          </Route>

          <Route element={<ProtectedRoute roles={WORKSPACE_ROLES.vendor} />}>
            <Route path="vendor" element={<RolePage role="Vendor" />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<RoleHomeRedirect />} />
    </Routes>
  );
}
