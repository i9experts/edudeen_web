import { RequirePermission } from './RequirePermission';
import { lazyWithRetry as lazy } from '@/utils/lazyWithRetry';
import { createBrowserRouter, Navigate } from 'react-router-dom';
import { getStoreSlugFromHost, isCustomDomainCandidate } from '@/utils/storefrontUrl';

// Root wrapper (reference nav + outlet + global Suspense)
import { RootLayout }   from '@/components/layouts/RootLayout';
import { RouterErrorScreen } from './RouterErrorScreen';

// Layouts — eagerly imported (needed as wrappers immediately)
import { BuyerLayout }  from '@/components/layouts/BuyerLayout';
import { AccountLayout } from '@/components/layouts/AccountLayout';
import { PublicLayout } from '@/components/layouts/PublicLayout';
import { SellerStoreRedirect } from './SellerStoreRedirect';
import { StoreLayout }  from '@/components/layouts/StoreLayout';
import { RequireRole }  from './RequireRole';
import { FeatureMaintenance } from '@/components/comman/ui/FeatureMaintenance';

// Critical conversion-path pages — eagerly imported so the highest-traffic
// storefront flow (home → login/register → product → cart → checkout)
// never shows a route-level Suspense spinner.
import { ProductDetail } from '@/features/buyer/pages/ProductDetail';
import { prefetchProduct } from '@/hooks/marketplace/useProductById';
import { CartPage }     from '@/features/buyer/pages/CartPage';
import { LoginPage }    from '@/features/auth/pages/LoginPage';
import { RegisterPage } from '@/features/auth/pages/RegisterPage';
import { MarketplaceRedirect } from '@/features/buyer/pages/MarketplaceRedirect';
import { CategoryRedirect, SearchRedirect } from '@/features/buyer/pages/BrowseRedirects';
import { NotForBuyers } from '@/router/NotForBuyers';
import { StorePathTabs } from '@/router/StorePathTabs';

// Remaining auth pages — eagerly imported too (no lazy/Suspense split), same
// reasoning as LoginPage/RegisterPage/OnboardingPage above: auth is always on
// the critical path, never worth a route-level Suspense flash.
import { ForgotPasswordPage } from '@/features/auth/pages/ForgotPasswordPage';
import { VerifyOTPPage }      from '@/features/auth/pages/VerifyOTPPage';
import { NewPasswordPage }    from '@/features/auth/pages/NewPasswordPage';

// Public marketing pages — eagerly imported (no lazy/Suspense split) per
// explicit instruction.
import { Homepage }             from '@/features/buyer/pages/Homepage';
import { BrowsePathPage }       from '@/features/buyer/pages/BrowsePathPage';
import RootStoreRedirect        from './RootStoreRedirect';

// ── Lazy helpers ──────────────────────────────────────────────────────────────
// Seller-only / admin-only entry pages (heavy: Stripe wizard) stay out of the main bundle.
// Admin shell (+ its admin API services) loads only on /admin routes.
const AdminLayout = lazy(() => import('@/components/layouts/AdminLayout').then(m => ({ default: m.AdminLayout })));
const OnboardingPage = lazy(() => import('@/features/auth/pages/onboard/OnboardingPage').then(m => ({ default: m.OnboardingPage })));
const AdminAcceptInvitePage = lazy(() => import('@/features/auth/pages/admin/AdminAcceptInvitePage').then(m => ({ default: m.AdminAcceptInvitePage })));
const CollaborationPage = lazy(() => import('@/features/admin/pages/collaboration/CollaborationPage').then(m => ({ default: m.CollaborationPage })));
const AdminLoginPage = lazy(() => import('@/features/auth/pages/admin/AdminLoginPage').then(m => ({ default: m.AdminLoginPage })));
const CheckoutPage = lazy(() => import('@/features/buyer/pages/CheckoutPage').then(m => ({ default: m.CheckoutPage })));
const GuestCheckoutPage = lazy(() => import('@/features/buyer/pages/GuestCheckoutPage').then(m => ({ default: m.GuestCheckoutPage })));
const PricingPage = lazy(() => import('@/features/buyer/pages/PricingPage').then(m => ({ default: m.PricingPage })));
const BecomeSellerPage = lazy(() => import('@/features/buyer/pages/BecomeSellerPage').then(m => ({ default: m.BecomeSellerPage })));
const FaqPage = lazy(() => import('@/features/buyer/pages/FaqPage').then(m => ({ default: m.FaqPage })));
const PrivacyPolicyPage = lazy(() => import('@/features/buyer/pages/PrivacyPolicyPage').then(m => ({ default: m.PrivacyPolicyPage })));
const DeleteAccountPage = lazy(() => import('@/features/buyer/pages/DeleteAccountPage').then(m => ({ default: m.DeleteAccountPage })));
const ContentPolicyPage = lazy(() => import('@/features/buyer/pages/ContentPolicyPage').then(m => ({ default: m.ContentPolicyPage })));
const ReportViolationPage = lazy(() => import('@/features/buyer/pages/ReportViolationPage').then(m => ({ default: m.ReportViolationPage })));
const StoreInvitePage = lazy(() => import('@/features/buyer/pages/StoreInvitePage').then(m => ({ default: m.StoreInvitePage })));
const SellerTermsPage = lazy(() => import('@/features/buyer/pages/SellerTermsPage').then(m => ({ default: m.SellerTermsPage })));
const TermsOfServicePage = lazy(() => import('@/features/buyer/pages/TermsOfServicePage').then(m => ({ default: m.TermsOfServicePage })));
const SitemapPage = lazy(() => import('@/features/buyer/pages/SitemapPage').then(m => ({ default: m.SitemapPage })));
const ReturnsPolicyPage = lazy(() => import('@/features/buyer/pages/ReturnsPolicyPage').then(m => ({ default: m.ReturnsPolicyPage })));
const CookiePolicyPage = lazy(() => import('@/features/buyer/pages/CookiePolicyPage').then(m => ({ default: m.CookiePolicyPage })));
const ContactUsPage = lazy(() => import('@/features/buyer/pages/ContactUsPage').then(m => ({ default: m.ContactUsPage })));
const AboutPage = lazy(() => import('@/features/buyer/pages/AboutPage').then(m => ({ default: m.AboutPage })));
const CoursesPage = lazy(() => import('@/features/buyer/pages/CoursesPage').then(m => ({ default: m.CoursesPage })));
const FreeResourcesPage = lazy(() => import('@/features/buyer/pages/FreeResourcesPage').then(m => ({ default: m.FreeResourcesPage })));
const ResourceTypePage = lazy(() => import('@/features/buyer/pages/ResourceTypePage').then(m => ({ default: m.ResourceTypePage })));
const GuidePage = lazy(() => import('@/features/buyer/pages/guides/GuidePages').then(m => ({ default: m.GuidePage })));
const GuidesIndexPage = lazy(() => import('@/features/buyer/pages/guides/GuidePages').then(m => ({ default: m.GuidesIndexPage })));
const BlogIndexPage = lazy(() => import('@/features/buyer/pages/guides/GuidePages').then(m => ({ default: m.BlogIndexPage })));
const BlogPostPage = lazy(() => import('@/features/buyer/pages/guides/GuidePages').then(m => ({ default: m.BlogPostPage })));
const CareersPage = lazy(() => import('@/features/buyer/pages/CareersPage').then(m => ({ default: m.CareersPage })));
const CareerJobPage = lazy(() => import('@/features/buyer/pages/CareersPage').then(m => ({ default: m.CareerJobPage })));
const ProductsOverviewPage = lazy(() => import('@/features/buyer/pages/products/ProductsOverviewPage').then(m => ({ default: m.ProductsOverviewPage })));
const PlatformProductPage = lazy(() => import('@/features/buyer/pages/products/PlatformProductPage').then(m => ({ default: m.PlatformProductPage })));
const SolutionsOverviewPage = lazy(() => import('@/features/buyer/pages/solutions/SolutionsOverviewPage').then(m => ({ default: m.SolutionsOverviewPage })));
const SolutionPage = lazy(() => import('@/features/buyer/pages/solutions/SolutionPage').then(m => ({ default: m.SolutionPage })));
const named = <T extends Record<string, unknown>>(
  p: Promise<T>,
  key: keyof T,
): Promise<{ default: T[keyof T] }> =>
  p.then(m => ({ default: m[key] }));

// ── Public / Buyer ────────────────────────────────────────────────────────────
const PkPaymentReturnPage = lazy(() => named(import('@/features/buyer/pages/PkPaymentReturnPage'), 'PkPaymentReturnPage'));
const PayAdvancePage = lazy(() => named(import('@/features/buyer/pages/PayAdvancePage'), 'PayAdvancePage'));
const OrderSuccessPage     = lazy(() => named(import('@/features/buyer/pages/OrderSuccessPage'),                'OrderSuccessPage'));
const SellerStorefront     = lazy(() => named(import('@/features/buyer/pages/SellerStorefront'),                'SellerStorefront'));
const StorefrontLayout     = lazy(() => named(import('@/features/storefront/StorefrontLayout'),                  'StorefrontLayout'));
const StorefrontCustomPage = lazy(() => named(import('@/features/buyer/pages/StorefrontCustomPage'),             'StorefrontCustomPage'));
const CategoryBrowsePage   = lazy(() => named(import('@/features/storefront/pages/CategoryBrowsePage'),           'CategoryBrowsePage'));
const CollectionDetailPage = lazy(() => named(import('@/features/storefront/pages/CollectionDetailPage'),         'CollectionDetailPage'));
const SearchResultsPage    = lazy(() => named(import('@/features/storefront/pages/SearchResultsPage'),            'SearchResultsPage'));
const ImageSearchPage          = lazy(() => named(import('@/features/buyer/pages/ImageSearchPage'), 'ImageSearchPage'));
const ComparePage              = lazy(() =>named(import('@/features/buyer/pages/ComparePage'),                       'ComparePage'));
const StorefrontBlogIndex  = lazy(() => named(import('@/features/buyer/pages/StorefrontBlogIndex'),              'StorefrontBlogIndex'));
const StorefrontBlogPost   = lazy(() => named(import('@/features/buyer/pages/StorefrontBlogPost'),               'StorefrontBlogPost'));
const StorefrontCartPage   = lazy(() => named(import('@/features/storefront/StorefrontCartPage'),                'StorefrontCartPage'));
const StorefrontLoginPage  = lazy(() => named(import('@/features/storefront/StorefrontLoginPage'),               'StorefrontLoginPage'));
const MaintenancePage      = lazy(() => named(import('@/features/buyer/pages/MaintenancePage'),                 'MaintenancePage'));

// ── Account (buyer) ───────────────────────────────────────────────────────────
const AccountDashboard     = lazy(() => named(import('@/features/buyer/pages/account/AccountDashboard'),        'AccountDashboard'));
const AccountOrders        = lazy(() => named(import('@/features/buyer/pages/MyOrdersPage'),                     'OrdersTab'));
const AccountOrderDetail   = lazy(() => named(import('@/features/buyer/pages/account/OrderDetailPage'),        'OrderDetailPage'));
const OrderPrint           = lazy(() => named(import('@/features/seller/store/Dashboard/StoreSection/orders/OrderPrintPage'), 'OrderPrintPage'));
const OrderInvoice         = lazy(() => named(import('@/features/buyer/pages/account/InvoicePage'),            'InvoicePage'));
const LearnHubPage         = lazy(() => named(import('@/features/buyer/pages/LearnPages'),                     'LearnHubPage'));
const LearnLevelPage       = lazy(() => named(import('@/features/buyer/pages/LearnPages'),                     'LearnLevelPage'));
const AccountWallet        = lazy(() => named(import('@/features/buyer/pages/account/WalletAccount'),           'WalletAccount'));
const AccountFollowing     = lazy(() => named(import('@/features/buyer/pages/account/FollowingStores'),         'FollowingStores'));
const AccountPremium       = lazy(() => named(import('@/features/buyer/pages/account/PremiumAccount'),          'PremiumAccount'));
const PremiumLanding        = lazy(() => named(import('@/features/buyer/pages/PremiumPage'),                     'PremiumPage'));
const AccountChildren      = lazy(() => named(import('@/features/buyer/pages/account/MyChildren'),             'MyChildren'));
const StoreQuestions     = lazy(() => named(import('@/features/seller/store/Dashboard/Operations/questions/StoreQuestions'), 'StoreQuestions'));
const AccountDownloads     = lazy(() => named(import('@/features/buyer/pages/account/Downloads'),                'Downloads'));
const AccountWishlist      = lazy(() => named(import('@/features/buyer/pages/account/Wishlist'),                 'Wishlist'));
const AccountReferrals     = lazy(() => named(import('@/features/buyer/pages/account/Referrals'),                'Referrals'));
const AccountReturns       = lazy(() => named(import('@/features/buyer/pages/account/ReturnsPage'),              'ReturnsPage'));
const AccountReviews       = lazy(() => named(import('@/features/buyer/pages/MyReviewsPage'),                    'ReviewsTab'));
const AccountPayments      = lazy(() => named(import('@/features/buyer/pages/account/Payments'),                 'Payments'));
const AccountMessages      = lazy(() => named(import('@/features/buyer/pages/account/Messages'),                 'Messages'));
// Real routes replacing Settings' old ?tab=<name> query-param switcher.
const AccountProfile       = lazy(() => named(import('@/features/buyer/pages/account/PersonalInfo'),             'PersonalInfo'));
const AccountSecurity      = lazy(() => named(import('@/features/buyer/pages/account/Security'),                 'Security'));
const AccountAddresses     = lazy(() => named(import('@/features/buyer/pages/account/Addresses'),                'Addresses'));
const AccountNotifications = lazy(() => named(import('@/features/buyer/pages/account/Notifications'),            'Notifications'));

// ── Seller ────────────────────────────────────────────────────────────────────
const SellerSettings      = lazy(() => named(import('@/features/seller/dashboard/settings/SellerSettings'),   'SellerSettings'));
const SellerShipping       = lazy(() => named(import('@/features/seller/dashboard/SellerShipping'),             'SellerShipping'));
const SellerMessages       = lazy(() => named(import('@/features/seller/dashboard/SellerMessages'),             'SellerMessages'));
const StorePageOverview    = lazy(() => named(import('@/features/seller/dashboard/storemodule/StorePageOverview'), 'StorePageOverview'));

// ── Store Workspace ───────────────────────────────────────────────────────────
const StoreDashboard     = lazy(() => import('@/features/seller/store/Dashboard/StoreDashboard'));
const StoreProductList   = lazy(() => import('@/features/seller/store/Dashboard/StoreSection/products/StoreProductList'));
const StoreAddProduct    = lazy(() => import('@/features/seller/store/Dashboard/StoreSection/products/StoreAddProduct'));
const StoreBulkUpload   = lazy(() => import('@/features/seller/store/Dashboard/StoreSection/products/StoreBulkUpload'));
const MoveFromShopify    = lazy(() => import('@/features/seller/store/Dashboard/StoreSection/shopify/MoveFromShopify'));
const SellerArStudio     = lazy(() => import('@/features/seller/store/Dashboard/StoreSection/ar/ArStudio'));
const SellerArProject    = lazy(() => import('@/features/seller/store/Dashboard/StoreSection/ar/ArProjectPage'));
const ShopifyContacts    = lazy(() => import('@/features/seller/store/Dashboard/StoreSection/shopify/ShopifyContacts'));
const ShopifyOrderHistory = lazy(() => import('@/features/seller/store/Dashboard/StoreSection/shopify/ShopifyOrderHistory'));
const StoreEditProduct   = lazy(() => import('@/features/seller/store/Dashboard/StoreSection/products/StoreEditProduct'));
const StoreProductDetail = lazy(() => import('@/features/seller/store/Dashboard/StoreSection/products/StoreProductDetail'));
const CourseBuilderRedirect = lazy(() => import('@/features/seller/store/Dashboard/StoreSection/products/CourseBuilderRedirect'));
const CourseStudents     = lazy(() => import('@/features/seller/store/Dashboard/StoreSection/products/CourseStudents'));
const StoreNotifications = lazy(() => import('@/features/seller/store/Dashboard/Manage/StoreNotifications').then(m => ({ default: m.StoreNotifications })));
const StoreHealthPage    = lazy(() => import('@/features/seller/store/Dashboard/Manage/StoreHealth').then(m => ({ default: m.StoreHealthPage })));
const SellerVerification = lazy(() => import('@/features/seller/store/Dashboard/Manage/SellerVerification'));
const SellerAcademy      = lazy(() => import('@/features/academy/SellerAcademy'));
const SellerAcademyCourse = lazy(() => import('@/features/academy/SellerAcademyCourse'));
const StoreStudents      = lazy(() => import('@/features/seller/store/Dashboard/StoreSection/customer/StoreStudents'));
const StoreCustomerList  = lazy(() => import('@/features/seller/store/Dashboard/StoreSection/customer/CustomerList'));
const StoreSettings      = lazy(() => import('@/features/seller/store/Dashboard/Manage/StoreSettings'));
const StoreCategories    = lazy(() => import('@/features/seller/store/Dashboard/Manage/StoreCategories'));
const StoreCollections   = lazy(() => import('@/features/seller/store/Dashboard/Manage/StoreCollections'));
const StoreBundles       = lazy(() => import('@/features/seller/store/Dashboard/Manage/StoreBundles'));
const BundlePage         = lazy(() => named(import('@/features/buyer/pages/BundlePage'), 'BundlePage'));
// OAuth return page for Search Console / GA4 / Merchant Center / Bing (admin and seller).
const AdminSeoCallback   = lazy(() => import('@/features/admin/components/seo/SeoIntegrationCallback').then(m => ({ default: () => <m.SeoIntegrationCallback side="admin" /> })));
const SellerSeoCallback  = lazy(() => import('@/features/admin/components/seo/SeoIntegrationCallback').then(m => ({ default: () => <m.SeoIntegrationCallback side="seller" /> })));
const CoursePlayerPage   = lazy(() => named(import('@/features/buyer/pages/CoursePlayerPage'), 'CoursePlayerPage'));
const CertificatePage    = lazy(() => named(import('@/features/buyer/pages/CertificatePage'), 'CertificatePage'));
const ShelfPage          = lazy(() => named(import('@/features/buyer/pages/ShelfPage'), 'ShelfPage'));
const AdminOnboardingSlides = lazy(() => named(import('@/features/admin/pages/AdminOnboardingSlides'), 'AdminOnboardingSlides'));
const AdminShelves       = lazy(() => named(import('@/features/admin/pages/AdminShelves'), 'AdminShelves'));
const AdminLearningPaths = lazy(() => named(import('@/features/admin/pages/AdminLearningPaths'), 'AdminLearningPaths'));
const SharedWishlistPage = lazy(() => named(import('@/features/buyer/pages/SharedWishlistPage'), 'SharedWishlistPage'));
const LearningPathsIndexPage = lazy(() => named(import('@/features/buyer/pages/LearningPathPages'), 'LearningPathsIndexPage'));
const PracticePage       = lazy(() => named(import('@/features/buyer/pages/PracticePage'), 'PracticePage'));
const LearningPathPage   = lazy(() => named(import('@/features/buyer/pages/LearningPathPages'), 'LearningPathPage'));
import { ActAsLocked } from '@/features/seller/components/ActAsLocked';
const StorePlanExpired   = lazy(() => import('@/features/seller/store/Dashboard/Manage/StorePlanExpired'));
const StorePlanBilling   = lazy(() => import('@/features/seller/store/Dashboard/Manage/StorePlanBilling'));
const StoreOrderList     = lazy(() => named(import('@/features/seller/store/Dashboard/StoreSection/orders/OrderList'),        'StoreOrderList'));
const StoreReturnList    = lazy(() => named(import('@/features/seller/store/Dashboard/StoreSection/returns/ReturnList'),      'StoreReturnList'));
const StoreAnalytics     = lazy(() => named(import('@/features/seller/store/Dashboard/Analytic/analytics/Analytics'),        'StoreAnalytics'));
const StoreAIStudio      = lazy(() => named(import('@/features/seller/store/Dashboard/Analytic/ai/AiStudio'),                'StoreAIStudio'));
const StoreSEO           = lazy(() => named(import('@/features/seller/store/Dashboard/Analytic/seo/StoreSEO'),               'StoreSEO'));
const StoreFinance       = lazy(() => named(import('@/features/seller/store/Dashboard/Operations/finance/Finance'),          'StoreFinance'));
const StoreReviews       = lazy(() => named(import('@/features/seller/store/Dashboard/Operations/reviews/reviews'),          'StoreReviews'));
const StoreInventory     = lazy(() => named(import('@/features/seller/store/Dashboard/Operations/inventory/Inventory'),      'StoreInventory'));
const StoreSaleApply     = lazy(() => named(import('@/features/seller/store/Dashboard/Operations/marketing/StoreSaleApply'), 'StoreSaleApply'));
const StoreMarketing     = lazy(() => named(import('@/features/seller/store/Dashboard/Operations/marketing/Marketing'),      'StoreMarketing'));

// ── Admin ─────────────────────────────────────────────────────────────────────
const AdminOverview      = lazy(() => named(import('@/features/admin/pages/AdminOverview'),                     'AdminOverview'));
const AdminAnalytics     = lazy(() => named(import('@/features/admin/pages/AdminAnalytics'),                    'AdminAnalytics'));
const AdminUsers         = lazy(() => named(import('@/features/admin/pages/AdminUsers'),                        'AdminUsers'));
const AdminModeration    = lazy(() => named(import('@/features/admin/pages/AdminModeration'),                   'AdminModeration'));
const AdminActivityLog   = lazy(() => named(import('@/features/admin/pages/AdminActivityLog'),                   'AdminActivityLog'));
const AdminMessagesHub    = lazy(() => named(import('@/features/admin/pages/AdminMessagesHub'),                  'AdminMessagesHub'));
const AdminMarketplace   = lazy(() => named(import('@/features/admin/pages/AdminMarketplace'),                  'AdminMarketplace'));
const AdminLeads         = lazy(() => named(import('@/features/admin/pages/AdminLeads'),                        'AdminLeads'));
const AdminRefunds       = lazy(() => named(import('@/features/admin/pages/AdminRefunds'),                      'AdminRefunds'));
const AdminPickupPoints = lazy(() => named(import('@/features/admin/pages/AdminPickupPoints'),                  'AdminPickupPoints'));
const AdminShippingZones = lazy(() => named(import('@/features/admin/pages/AdminShippingZones'),                'AdminShippingZones'));
const AdminOrders        = lazy(() => named(import('@/features/admin/pages/AdminOrders'),                       'AdminOrders'));
const AdminCategories    = lazy(() => named(import('@/features/admin/pages/AdminCategories'),                    'AdminCategories'));
const AdminPlatformPlans = lazy(() => named(import('@/features/admin/pages/AdminPlatformPlans'),                 'AdminPlatformPlans'));
const AdminFinance       = lazy(() => named(import('@/features/admin/pages/AdminFinance'),                      'AdminFinance'));
const AdminAnnouncements = lazy(() => named(import('@/features/admin/pages/AdminAnnouncements'),                'AdminAnnouncements'));
const AdminSellerKyc     = lazy(() => named(import('@/features/admin/pages/AdminSellerKyc'),                    'AdminSellerKyc'));
const AdminStores        = lazy(() => named(import('@/features/admin/pages/AdminStores'),                       'AdminStores'));
const AdminMyStores      = lazy(() => named(import('@/features/admin/pages/AdminMyStores'),                     'AdminMyStores'));
const AdminOperations    = lazy(() => named(import('@/features/admin/pages/AdminOperations'),                   'AdminOperations'));
const AdminGuides        = lazy(() => named(import('@/features/admin/pages/guides/AdminGuides'),            'AdminGuides'));
const AdminGuideEdit     = lazy(() => named(import('@/features/admin/pages/guides/AdminGuides'),            'AdminGuideEdit'));
const AdminDispatch      = lazy(() => named(import('@/features/admin/pages/AdminDispatch'),                     'AdminDispatch'));
const AdminPostex        = lazy(() => named(import('@/features/admin/pages/postex/AdminPostex'),                'AdminPostex'));
const AdminRiders        = lazy(() => named(import('@/features/admin/pages/AdminRiders'),                       'AdminRiders'));
const AdminSellerCredit  = lazy(() => named(import('@/features/admin/pages/AdminSellerCredit'),                 'AdminSellerCredit'));
const RiderApp           = lazy(() => named(import('@/features/rider/RiderApp'),                                'RiderApp'));
const AdminOperationsStore = lazy(() => named(import('@/features/admin/pages/AdminOperationsStore'),            'AdminOperationsStore'));
const AdminTeamPerformance = lazy(() => named(import('@/features/admin/pages/AdminTeamPerformance'),            'AdminTeamPerformance'));
const AdminTeamMember    = lazy(() => named(import('@/features/admin/pages/AdminTeamMember'),                   'AdminTeamMember'));
const AdminAccounting      = lazy(() => named(import('@/features/admin/pages/accounting/AdminAccounting'),      'AdminAccounting'));
const AdminJournals        = lazy(() => named(import('@/features/admin/pages/accounting/AdminJournals'),        'AdminJournals'));
const AdminOpeningBalances = lazy(() => named(import('@/features/admin/pages/accounting/AdminOpeningBalances'), 'AdminOpeningBalances'));
const AdminChartOfAccounts = lazy(() => named(import('@/features/admin/pages/accounting/AdminChartOfAccounts'), 'AdminChartOfAccounts'));
const AdminFixedAssets     = lazy(() => named(import('@/features/admin/pages/accounting/AdminFixedAssets'),     'AdminFixedAssets'));
const AdminAcctPeriods     = lazy(() => named(import('@/features/admin/pages/accounting/AdminAcctPeriods'),     'AdminAcctPeriods'));
const AdminAcctPosting     = lazy(() => named(import('@/features/admin/pages/accounting/AdminAcctPosting'),     'AdminAcctPosting'));
const AdminAcctReports     = lazy(() => named(import('@/features/admin/pages/accounting/AdminAcctReports'),     'AdminAcctReports'));
const AdminStripeSettlements = lazy(() => named(import('@/features/admin/pages/accounting/AdminStripeSettlements'), 'AdminStripeSettlements'));
const AdminGiftCardSettlements = lazy(() => named(import('@/features/admin/pages/accounting/AdminGiftCardSettlements'), 'AdminGiftCardSettlements'));
const AdminCodRemittances  = lazy(() => named(import('@/features/admin/pages/accounting/AdminCodRemittances'),  'AdminCodRemittances'));
const AdminCodRemittance   = lazy(() => named(import('@/features/admin/pages/accounting/AdminCodRemittance'),   'AdminCodRemittance'));
const AdminCourierInvoices = lazy(() => named(import('@/features/admin/pages/accounting/AdminCourierInvoices'), 'AdminCourierInvoices'));
const AdminCourierInvoice  = lazy(() => named(import('@/features/admin/pages/accounting/AdminCourierInvoice'),  'AdminCourierInvoice'));
const AdminPayrollRuns     = lazy(() => named(import('@/features/admin/pages/payroll/AdminPayrollRuns'),     'AdminPayrollRuns'));
const AdminPayrollRun      = lazy(() => named(import('@/features/admin/pages/payroll/AdminPayrollRun'),      'AdminPayrollRun'));
const AdminPayProfiles     = lazy(() => named(import('@/features/admin/pages/payroll/AdminPayProfiles'),     'AdminPayProfiles'));
const AdminPayProfile      = lazy(() => named(import('@/features/admin/pages/payroll/AdminPayProfile'),      'AdminPayProfile'));
const AdminPayrollClaims   = lazy(() => named(import('@/features/admin/pages/payroll/AdminPayrollClaims'),   'AdminPayrollClaims'));
const AdminPayrollAdvances = lazy(() => named(import('@/features/admin/pages/payroll/AdminPayrollAdvances'), 'AdminPayrollAdvances'));
const AdminPayrollTax      = lazy(() => named(import('@/features/admin/pages/payroll/AdminPayrollTax'),      'AdminPayrollTax'));
const AdminPayrollReports  = lazy(() => named(import('@/features/admin/pages/payroll/AdminPayrollReports'),  'AdminPayrollReports'));
const AdminMyPay           = lazy(() => named(import('@/features/admin/pages/payroll/AdminMyPay'),           'AdminMyPay'));
const AdminStatutoryPayments  = lazy(() => named(import('@/features/admin/pages/payroll/AdminStatutoryPayments'),  'AdminStatutoryPayments'));
const AdminStatutoryStatement = lazy(() => named(import('@/features/admin/pages/payroll/AdminStatutoryStatement'), 'AdminStatutoryStatement'));
const AdminAcademy       = lazy(() => named(import('@/features/admin/pages/AdminAcademy'),                      'AdminAcademy'));
const AdminCareers        = lazy(() => named(import('@/features/admin/pages/careers/AdminCareers'), 'AdminCareers'));
const AdminHomeCards      = lazy(() => named(import('@/features/admin/pages/AdminHomeCards'),                     'AdminHomeCards'));
const AdminBanners       = lazy(() => named(import('@/features/admin/pages/AdminBanners'),                       'AdminBanners'));
const AdminFaqs          = lazy(() => named(import('@/features/admin/pages/AdminFaqs'),                          'AdminFaqs'));
const AdminEmailAlerts   = lazy(() => named(import('@/features/admin/pages/AdminEmailAlerts'),                   'AdminEmailAlerts'));
const AdminTestimonials  = lazy(() => named(import('@/features/admin/pages/AdminTestimonials'),                  'AdminTestimonials'));
const AdminPremium = lazy(() => named(import('@/features/admin/pages/AdminPremium'), 'AdminPremium'));
const AdminManualPayments = lazy(() => named(import('@/features/admin/pages/AdminManualPayments'),               'AdminManualPayments'));
const AdminCommissionRules = lazy(() => named(import('@/features/admin/pages/AdminCommissionRules'),             'AdminCommissionRules'));
const AdminConfig        = lazy(() => named(import('@/features/admin/pages/AdminConfig'),                       'AdminConfig'));
const AdminFxSettings    = lazy(() => named(import('@/features/admin/pages/AdminFxSettings'),                   'AdminFxSettings'));
const AdminMarketing     = lazy(() => named(import('@/features/admin/pages/AdminMarketing'),                     'AdminMarketing'));
const AdminSettings      = lazy(() => named(import('@/features/admin/pages/settings/AdminSettings'),           'AdminSettings'));
const AdminSEO           = lazy(() => named(import('@/features/admin/pages/AdminSEO'),                          'AdminSEO'));
const AdminAiStudio      = lazy(() => named(import('@/features/admin/pages/AdminAiStudio'),                     'AdminAiStudio'));
const AdminGrowth        = lazy(() => named(import('@/features/admin/pages/growth/AdminGrowth'),             'AdminGrowth'));
const AdminArStudio      = lazy(() => named(import('@/features/admin/pages/ar/AdminArStudio'),                  'AdminArStudio'));
const AdminTrust         = lazy(() => named(import('@/features/admin/pages/trust/AdminTrust'),                  'AdminTrust'));
const AdminBankPayments  = lazy(() => named(import('@/features/admin/pages/bank/AdminBankPayments'),          'AdminBankPayments'));
const AdminArProject     = lazy(() => named(import('@/features/admin/pages/ar/AdminArProject'),                 'AdminArProject'));

// ── Storefront subdomain router ────────────────────────────────────────────────
// A store's own subdomain (`hello.edudeen.com`) serves ONLY its storefront
// — home/blog/custom-pages — never the marketplace/seller/admin app. Kept as
// a wholly separate route tree (not a branch of the main tree) since a
// `:pageSlug` catch-all would otherwise have to coexist with dozens of
// unrelated top-level paths (`/marketplace`, `/cart`, `/admin`, ...) on the
// same origin — instead the two trees never overlap, selected once at boot
// by `getStoreSlugFromHost()` below.
const storefrontRouter = createBrowserRouter([
  {
    element: <RootLayout />,
    errorElement: <RouterErrorScreen />,
    children: [
      {
        path: '/',
        element: <StorefrontLayout />,
        children: [
          { index: true, element: <SellerStorefront /> },
          { path: 'blog', element: <StorefrontBlogIndex /> },
          { path: 'blog/:postSlug', element: <StorefrontBlogPost /> },
          { path: 'cart', element: <StorefrontCartPage /> },
          { path: 'login', element: <StorefrontLoginPage /> },
          // Must come before the `:pageSlug` catch-all below — 'category'/
          // 'collections' are reserved custom-page slugs precisely so they
          // can never collide with these (see RESERVED_CUSTOM_PAGE_SLUGS).
          { path: 'category/:slugOrId', element: <CategoryBrowsePage /> },
          { path: 'collections/:slugOrId', element: <CollectionDetailPage /> },
          { path: 'search', element: <SearchResultsPage /> },
          { path: ':pageSlug', element: <StorefrontCustomPage /> },
        ],
      },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
]);

// ── Main app router (marketplace/buyer/seller/admin — the apex domain) ────────
// Related store pages grouped under one sidebar entry (each tab keeps its own URL).
const CATALOG_TABS = [
  { id: 'categories',  label: 'Categories',  element: <StoreCategories /> },
  { id: 'collections', label: 'Collections', element: <StoreCollections /> },
  { id: 'bundles',     label: 'Bundles',     element: <StoreBundles /> },
];
const FEEDBACK_TABS = [
  { id: 'reviews',   label: 'Reviews',   element: <StoreReviews /> },
  { id: 'questions', label: 'Questions', element: <StoreQuestions /> },
];

const mainRouter = createBrowserRouter([
  {
    element: <RootLayout />,
    errorElement: <RouterErrorScreen />,
    children: [

      // ── All buyer-facing pages — BuyerLayout adds the mobile bottom nav ─
      {
        element: <BuyerLayout />,
        children: [
          // Pages that also need the public marketing top navbar
          {
            path: '/',
            element: <PublicLayout />,
            children: [
              { path: 'pricing',         element: <NotForBuyers><PricingPage /></NotForBuyers> },
              { path: 'sellers',         element: <Navigate to="/become-a-seller" replace /> },
              { path: 'become-a-seller', element: <BecomeSellerPage /> },
              { path: 'faq',            element: <FaqPage /> },
              { path: 'help',            element: <Navigate to="/faq" replace /> },
              { path: 'privacy-policy',  element: <PrivacyPolicyPage /> },
              { path: 'delete-account',  element: <DeleteAccountPage /> },
              { path: 'terms-of-service', element: <TermsOfServicePage /> },
              { path: 'seller-terms',    element: <SellerTermsPage /> },
              { path: 'store-invite/:token', element: <StoreInvitePage /> },
              { path: 'content-policy',  element: <ContentPolicyPage /> },
              { path: 'report-violation', element: <ReportViolationPage /> },
              { path: 'cookie-policy',   element: <CookiePolicyPage /> },
              { path: 'returns',         element: <ReturnsPolicyPage /> },
              { path: 'contact-us',      element: <ContactUsPage /> },
              { path: 'contact',         element: <Navigate to="/contact-us" replace /> },
              { path: 'about',           element: <AboutPage /> },
              { path: 'products',        element: <NotForBuyers><ProductsOverviewPage /></NotForBuyers> },
              { path: 'products/:slug',  element: <NotForBuyers><PlatformProductPage /></NotForBuyers> },
              { path: 'solutions',       element: <NotForBuyers><SolutionsOverviewPage /></NotForBuyers> },
              { path: 'solutions/:slug', element: <NotForBuyers><SolutionPage /></NotForBuyers> },
            ],
          },
          // Account — nested routes, each section is its own deep-linkable page
          {
            path: 'account',
            element: <AccountLayout />,
            children: [
              { index: true,          element: <Navigate to="dashboard" replace /> },
              { path: 'dashboard',     element: <AccountDashboard /> },
              { path: 'orders',        element: <FeatureMaintenance feature="orders"><AccountOrders /></FeatureMaintenance> },
              { path: 'orders/:orderId', element: <FeatureMaintenance feature="orders"><AccountOrderDetail /></FeatureMaintenance> },
              { path: 'returns',       element: <FeatureMaintenance feature="orders"><AccountReturns /></FeatureMaintenance> },
              { path: 'referrals',     element: <AccountReferrals /> },
              { path: 'downloads',     element: <AccountDownloads /> },
              { path: 'children',      element: <AccountChildren /> },
              { path: 'premium',       element: <AccountPremium /> },
              { path: 'wallet',        element: <AccountWallet /> },
              { path: 'wishlist',      element: <FeatureMaintenance feature="cart"><AccountWishlist /></FeatureMaintenance> },
              { path: 'following',     element: <FeatureMaintenance feature="stores"><AccountFollowing /></FeatureMaintenance> },
              { path: 'reviews',       element: <FeatureMaintenance feature="reviews"><AccountReviews /></FeatureMaintenance> },
              { path: 'payments',      element: <AccountPayments /> },
              { path: 'profile',       element: <AccountProfile /> },
              { path: 'security',      element: <AccountSecurity /> },
              { path: 'addresses',     element: <AccountAddresses /> },
              { path: 'notifications', element: <AccountNotifications /> },
              // Settings merged into Profile — old bookmarks/links still land somewhere real.
              { path: 'settings',      element: <Navigate to="/account/profile" replace /> },
              { path: 'messages',      element: <FeatureMaintenance feature="messaging"><AccountMessages /></FeatureMaintenance> },
            ],
          },
          // Old / guessed order URLs land on the real orders page.
          { path: 'my-orders',       element: <Navigate to="/account/orders" replace /> },
          { path: 'orders',          element: <Navigate to="/account/orders" replace /> },
          // Pages with their own embedded navbar (no PublicLayout wrapper needed)
          { index: true,             element: <Homepage /> },
          // The homepage is the shop — the old separate marketplace pages
          // (/marketplace) forward there so old links keep working.
          { path: 'marketplace/:slugOrId?', element: <MarketplaceRedirect /> },
          // Old bookmarks: these pages were merged into the homepage.
          { path: 'education/*',            element: <Navigate to="/" replace /> },
          { path: 'EducationMarketplace',   element: <Navigate to="/" replace /> },
          { path: 'cart',            element: <FeatureMaintenance feature="cart" variant="page"><CartPage /></FeatureMaintenance> },
          // Premium uses the standard buyer header (search, cart, wishlist), rendered by the page itself like the cart.
          { path: 'premium',         element: <PremiumLanding /> },
          // Sitemap & guides: for shoppers, so it renders the buyer header itself too.
          { path: 'sitemap',         element: <SitemapPage /> },
          { path: 'checkout',        element: <CheckoutPage /> },
          // Cash on Delivery without an account (physical items only).
          { path: 'checkout/guest',  element: <GuestCheckoutPage /> },
          { path: 'order-success',   element: <OrderSuccessPage /> },
          { path: 'payment/pk-return', element: <PkPaymentReturnPage /> },
          { path: 'pay-advance/:orderId', element: <PayAdvancePage /> },
          { path: 'product/:slug',   loader: ({ params }) => { prefetchProduct(params.slug); return null; }, element:<FeatureMaintenance feature="product_page" variant="page"><ProductDetail /></FeatureMaintenance> },
          { path: 'search',          element: <SearchRedirect /> },
          { path: 'compare',         element: <FeatureMaintenance feature="product_page" variant="page"><ComparePage /></FeatureMaintenance> },
          { path: 'image-search',    element: <FeatureMaintenance feature="search" variant="page"><ImageSearchPage /></FeatureMaintenance> },
          { path: 'c/:slug',         element: <CategoryRedirect /> },
          // Shareable class x subject listings (/browse/class-5/math): the same shop view as /?class=&category=.
          { path: 'browse/:class/:subject?', element: <BrowsePathPage /> },
          // Online courses only (same browse view, format pinned). /?format=course keeps working.
          { path: 'courses',         element: <CoursesPage /> },
          { path: 'free',            element: <FreeResourcesPage /> },
          { path: 'resources/:type', element: <ResourceTypePage /> },
          // SEO guide pages (Admin -> Guides).
          { path: 'guides',          element: <GuidesIndexPage /> },
          { path: 'guides/:slug',    element: <GuidePage /> },
          { path: 'blog',            element: <BlogIndexPage /> },
          { path: 'blog/:slug',      element: <BlogPostPage /> },
          { path: 'careers',         element: <CareersPage /> },
          { path: 'careers/:slug',   element: <CareerJobPage /> },
          // Grade and subject landing pages (/learn/primary-school/mathematics).
          { path: 'learn',           element: <FeatureMaintenance feature="learn" variant="page"><LearnHubPage /></FeatureMaintenance> },
          { path: 'learn/:level/:subject?', element: <FeatureMaintenance feature="learn" variant="page"><LearnLevelPage /></FeatureMaintenance> },
          { path: 'wishlist/shared/:token', element: <SharedWishlistPage /> },
          { path: 'learning-paths', element: <FeatureMaintenance feature="learn" variant="page"><LearningPathsIndexPage /></FeatureMaintenance> },
          { path: 'learning-paths/:slug', element: <FeatureMaintenance feature="learn" variant="page"><LearningPathPage /></FeatureMaintenance> },
          { path: 'practice/:slug', element: <PracticePage /> },
          { path: 'bundles/:slug', element: <BundlePage /> },
          { path: 'picks/:slug', element: <ShelfPage /> }, { path: 'seasonal/:slug', element: <ShelfPage /> },
        ],
      },

      // ── A seller's store as a page inside Edudeen (`/shop/<slug>`) — same
      //    themed storefront the store's subdomain serves, same child pages. ──
      {
        path: '/shop/:storeSlug',
        element: <StorefrontLayout />,
        children: [
          { index: true, element: <SellerStorefront /> },
          { path: 'blog', element: <StorefrontBlogIndex /> },
          { path: 'blog/:postSlug', element: <StorefrontBlogPost /> },
          // One Edudeen cart + checkout for every store.
          { path: 'cart', element: <Navigate to="/cart" replace /> },
          { path: 'category/:slugOrId', element: <CategoryBrowsePage /> },
          { path: 'collections/:slugOrId', element: <CollectionDetailPage /> },
          { path: 'search', element: <SearchResultsPage /> },
          { path: ':pageSlug', element: <StorefrontCustomPage /> },
        ],
      },

      // ── Maintenance mode (backend 503 redirects here — see client.ts) ──
      { path: '/maintenance',     element: <MaintenancePage /> },

      // Printable invoice — no app chrome, so printing gives a clean page.
      { path: '/account/orders/:orderId/invoice', element: <OrderInvoice /> },
      // Seller packing slips / invoices — outside StoreLayout so the sidebar never prints.
      { path: '/store/:storeId/orders/print', element: <OrderPrint /> },
      { path: '/course/:slug', element: <CoursePlayerPage /> },
      { path: '/certificates/:code', element: <CertificatePage /> },
      { path: '/seo/integrations/callback', element: <SellerSeoCallback /> },
      // Rider app (Edudeen riders sign in on the team sign-in page; phone-first, no app chrome).
      { path: '/rider', element: <RiderApp /> },

      // ── Auth ──────────────────────────────────────────────────────────
      { path: '/login',           element: <LoginPage /> },
      { path: '/admin/login',     element: <AdminLoginPage /> },
      { path: '/admin/accept-invite/:token', element: <AdminAcceptInvitePage /> },
      { path: '/register',        element: <RegisterPage /> },
      { path: '/onboard',      element: <OnboardingPage /> },
      { path: '/forgot-password', element: <ForgotPasswordPage /> },
      { path: '/verify-otp',      element: <VerifyOTPPage /> },
      { path: '/new-password',    element: <NewPasswordPage /> },


      // ── Retired theme / live previews — stores now use Edudeen's own design,
      //    so old preview links land on the seller's Store Page instead. ──
      { path: '/store/:storeId/theme-preview/:themeId', element: <Navigate to="../../storebuilder" relative="path" replace /> },
      { path: '/store/:storeId/live-preview', element: <Navigate to="../storebuilder" relative="path" replace /> },

      // ── Old seller-level pages — there's no separate seller dashboard, so these
      //    all open one of the seller's stores' own workspace (SellerStoreRedirect /
      //    resolveSellerDestination pick which one). ──────────────────────────
      {
        path: '/seller',
        children: [
          { index: true,           element: <SellerStoreRedirect /> },
          { path: 'analytics',     element: <SellerStoreRedirect to="analytics" /> },
          { path: 'stores',        element: <SellerStoreRedirect /> },
          { path: 'store',         element: <SellerStoreRedirect to="storebuilder" /> },
          { path: 'settings',      element: <SellerStoreRedirect to="account" /> },
          { path: 'products',      element: <SellerStoreRedirect to="products" /> },
          { path: 'orders',        element: <SellerStoreRedirect to="orders" /> },
          { path: 'finance',       element: <SellerStoreRedirect to="finance" /> },
          { path: 'plan-billing',  element: <SellerStoreRedirect to="plan-billing" /> },
          { path: 'marketing',     element: <SellerStoreRedirect to="marketing" /> },
          { path: 'academy',       element: <SellerStoreRedirect to="academy" /> },
          { path: 'verification',  element: <SellerStoreRedirect to="verification" /> },
          { path: '*',             element: <SellerStoreRedirect /> },
        ],
      },

      // ── Store Workspace (each store's own mini-admin panel) ──────────
      {
        path: '/store/:storeId',
        element: <StoreLayout />,
        children: [
          { index: true,                              element: <Navigate to="dashboard" replace /> },
          { path: 'dashboard',                        element: <StoreDashboard /> },
          { path: 'orders',                           element: <StoreOrderList /> },
          { path: 'orders/shopify',                   element: <ShopifyOrderHistory /> },
          { path: 'products',                         element: <StoreProductList /> },
          { path: 'products/add',                     element: <StoreAddProduct /> },
          { path: 'products/bulk',                    element: <StoreBulkUpload /> },
          { path: 'shopify',                          element: <MoveFromShopify /> },
          { path: 'ar',                               element: <SellerArStudio /> },
          { path: 'ar/:projectId',                    element: <SellerArProject /> },
          { path: 'products/edit/:productId',         element: <StoreEditProduct /> },
          { path: 'products/detail/:productId',       element: <StoreProductDetail /> },
          { path: 'products/:productId/course',       element: <CourseBuilderRedirect /> },
          { path: 'products/:productId/course/students', element: <CourseStudents /> },
          { path: 'customer/list',                    element: <StoreCustomerList /> },
          { path: 'customer/shopify',                 element: <ShopifyContacts /> },
          { path: 'students',                         element: <StoreStudents /> },
          { path: 'analytics',                        element: <StoreAnalytics /> },
          { path: 'settings',                         element: <StoreSettings /> },
          { path: 'account',                          element: <ActAsLocked what="Account settings"><SellerSettings /></ActAsLocked> },
          { path: 'notifications',                    element: <StoreNotifications /> },
          { path: 'health',                           element: <StoreHealthPage /> },
          { path: 'academy',                          element: <SellerAcademy /> },
          { path: 'academy/:slug',                    element: <SellerAcademyCourse /> },
          { path: 'categories',                       element: <StorePathTabs tabs={CATALOG_TABS} /> },
          { path: 'collections',                      element: <StorePathTabs tabs={CATALOG_TABS} /> },
          { path: 'bundles',                          element: <StorePathTabs tabs={CATALOG_TABS} /> },
          { path: 'plan-billing',                     element: <ActAsLocked what="Plan & Billing"><StorePlanBilling /></ActAsLocked> },
          { path: 'plan-expired',                     element: <ActAsLocked what="Plan & Billing"><StorePlanExpired /></ActAsLocked> },
          { path: 'storebuilder',                     element: <StorePageOverview /> },
          { path: 'returns',                          element: <StoreReturnList /> },
          { path: 'seo',                              element: <StoreSEO /> },
          { path: 'ai/studio',                        element: <StoreAIStudio /> },
          { path: 'reviews',                          element: <StorePathTabs tabs={FEEDBACK_TABS} /> },
          { path: 'questions',                        element: <StorePathTabs tabs={FEEDBACK_TABS} /> },
          { path: 'finance',                          element: <ActAsLocked what="Earnings and payouts" blockKind="collaborator"><StoreFinance /></ActAsLocked> },
          { path: 'verification',                     element: <ActAsLocked what="Identity verification"><SellerVerification /></ActAsLocked> },
          { path: 'inventory',                        element: <StoreInventory /> },
          { path: 'marketing',                        element: <StoreMarketing /> },
          { path: 'marketing/sale/:campaignId',       element: <StoreSaleApply /> },
          { path: 'loyalty',                          element: <StoreMarketing defaultView={{ group: 'advanced', tab: 'loyalty' }} /> },
          // Retired: the page only showed placeholder "connected apps".
          { path: 'integrations',                     element: <Navigate to="../dashboard" replace /> },
          { path: 'activity',                         element: <Navigate to="../settings" replace /> },
          { path: 'followers',                        element: <Navigate to="../customer/list" replace /> },
          { path: 'shipping',                         element: <SellerShipping /> },
          { path: 'messages',                         element: <SellerMessages /> },
        ],
      },

      // ── Admin pages ───────────────────────────────────────────────────
      {
        path: '/admin',
        element: <AdminLayout />,
        children: [
          { index: true,          element: <AdminOverview /> },
          { path: 'analytics',    element: <RequireRole role="admin"><AdminAnalytics /></RequireRole> },
          { path: 'growth',       element: <RequirePermission nav="growth"><RequireRole role="admin"><AdminGrowth /></RequireRole></RequirePermission> },
          { path: 'users',        element: <RequirePermission nav="users"><RequireRole role="admin"><AdminUsers /></RequireRole></RequirePermission> },
          { path: 'moderation',   element: <RequirePermission nav="moderation"><RequireRole role="admin"><AdminModeration /></RequireRole></RequirePermission> },
          { path: 'activity-log', element: <RequirePermission nav="activity-log"><RequireRole role="admin"><AdminActivityLog /></RequireRole></RequirePermission> },
          { path: 'messages',     element: <AdminMessagesHub /> },
          { path: 'leads',        element: <RequirePermission nav="leads"><RequireRole role="admin"><AdminLeads /></RequireRole></RequirePermission> },
          { path: 'refunds',      element: <RequirePermission nav="refunds"><RequireRole role="admin"><AdminRefunds /></RequireRole></RequirePermission> },
          { path: 'pickup-points', element: <RequirePermission nav="pickup-points"><RequireRole role="admin"><AdminPickupPoints /></RequireRole></RequirePermission> },
          { path: 'shipping-zones', element: <RequirePermission nav="shipping-zones"><RequireRole role="admin"><AdminShippingZones /></RequireRole></RequirePermission> },
          { path: 'picks', element: <RequirePermission nav="picks"><RequireRole role="admin"><AdminShelves /></RequireRole></RequirePermission> },
          { path: 'learning-paths', element: <RequirePermission nav="learning-paths"><RequireRole role="admin"><AdminLearningPaths /></RequireRole></RequirePermission> },
          { path: 'app-slides', element: <RequirePermission nav="app-slides"><RequireRole role="admin"><AdminOnboardingSlides /></RequireRole></RequirePermission> },
          { path: 'orders',       element: <RequireRole role="admin"><AdminOrders /></RequireRole> },
          { path: 'marketplace',  element: <RequirePermission nav="marketplace"><RequireRole role="admin"><AdminMarketplace /></RequireRole></RequirePermission> },
          { path: 'categories',   element: <RequirePermission nav="categories"><AdminCategories /></RequirePermission> },
          { path: 'platform-plans',element: <RequirePermission nav="platform-plans"><AdminPlatformPlans /></RequirePermission> },
          { path: 'finance',      element: <RequireRole role="admin"><AdminFinance /></RequireRole> },
          { path: 'premium', element: <RequireRole role="admin"><AdminPremium /></RequireRole> },
          { path: 'ar',      element: <RequirePermission nav="ar-studio"><RequireRole role="admin"><AdminArStudio /></RequireRole></RequirePermission> },
          { path: 'trust',   element: <RequirePermission nav="trust"><RequireRole role="admin"><AdminTrust /></RequireRole></RequirePermission> },
          { path: 'ar/:id',  element: <RequirePermission nav="ar-studio"><RequireRole role="admin"><AdminArProject /></RequireRole></RequirePermission> },
          { path: 'manual-payments', element: <RequirePermission nav="manual-payments"><RequireRole role="admin"><AdminManualPayments /></RequireRole></RequirePermission> },
          { path: 'bank-payments', element: <RequirePermission nav="bank-payments"><RequireRole role="admin"><AdminBankPayments /></RequireRole></RequirePermission> },
          { path: 'seller-kyc',   element: <RequirePermission nav="seller-kyc"><RequireRole role="admin"><AdminSellerKyc /></RequireRole></RequirePermission> },
          { path: 'stores',       element: <RequirePermission nav="stores"><RequireRole role="admin"><AdminStores /></RequireRole></RequirePermission> },
          { path: 'my-stores',    element: <RequirePermission nav="my-stores"><RequireRole role="admin"><AdminMyStores /></RequireRole></RequirePermission> },
          { path: 'operations',   element: <RequirePermission nav="operations"><RequireRole role="admin"><AdminOperations /></RequireRole></RequirePermission> },
          { path: 'dispatch',     element: <RequirePermission nav="dispatch"><RequireRole role="admin"><AdminDispatch /></RequireRole></RequirePermission> },
          { path: 'postex',       element: <RequirePermission nav="postex"><RequireRole role="admin"><AdminPostex /></RequireRole></RequirePermission> },
          { path: 'riders',       element: <RequirePermission nav="riders"><RequireRole role="admin"><AdminRiders /></RequireRole></RequirePermission> },
          { path: 'seller-credit', element: <RequirePermission nav="seller-credit"><RequireRole role="admin"><AdminSellerCredit /></RequireRole></RequirePermission> },
          { path: 'operations/:storeId', element: <RequirePermission nav="operations"><RequireRole role="admin"><AdminOperationsStore /></RequireRole></RequirePermission> },
          { path: 'team',         element: <RequirePermission nav="team-performance"><RequireRole role="admin"><AdminTeamPerformance /></RequireRole></RequirePermission> },
          { path: 'accounting', element: <RequirePermission nav="accounting"><RequireRole role="admin"><AdminAccounting /></RequireRole></RequirePermission> },
          { path: 'accounting/journals', element: <RequirePermission nav="accounting"><RequireRole role="admin"><AdminJournals /></RequireRole></RequirePermission> },
          { path: 'accounting/opening-balances', element: <RequirePermission nav="accounting"><RequireRole role="admin"><AdminOpeningBalances /></RequireRole></RequirePermission> },
          { path: 'accounting/accounts', element: <RequirePermission nav="accounting"><RequireRole role="admin"><AdminChartOfAccounts /></RequireRole></RequirePermission> },
          { path: 'accounting/assets', element: <RequirePermission nav="accounting"><RequireRole role="admin"><AdminFixedAssets /></RequireRole></RequirePermission> },
          { path: 'accounting/periods', element: <RequirePermission nav="accounting"><RequireRole role="admin"><AdminAcctPeriods /></RequireRole></RequirePermission> },
          { path: 'accounting/posting', element: <RequirePermission nav="accounting"><RequireRole role="admin"><AdminAcctPosting /></RequireRole></RequirePermission> },
          { path: 'accounting/reports', element: <RequirePermission nav="accounting"><RequireRole role="admin"><AdminAcctReports /></RequireRole></RequirePermission> },
          { path: 'accounting/reports/:name', element: <RequirePermission nav="accounting"><RequireRole role="admin"><AdminAcctReports /></RequireRole></RequirePermission> },
          { path: 'accounting/stripe', element: <RequirePermission nav="accounting"><RequireRole role="admin"><AdminStripeSettlements /></RequireRole></RequirePermission> },
          { path: 'accounting/gift-card-settlements', element: <RequirePermission nav="accounting"><RequireRole role="admin"><AdminGiftCardSettlements /></RequireRole></RequirePermission> },
          { path: 'accounting/cod', element: <RequirePermission nav="accounting"><RequireRole role="admin"><AdminCodRemittances /></RequireRole></RequirePermission> },
          { path: 'accounting/cod/:id', element: <RequirePermission nav="accounting"><RequireRole role="admin"><AdminCodRemittance /></RequireRole></RequirePermission> },
          { path: 'accounting/courier-invoices', element: <RequirePermission nav="accounting"><RequireRole role="admin"><AdminCourierInvoices /></RequireRole></RequirePermission> },
          { path: 'accounting/courier-invoices/:id', element: <RequirePermission nav="accounting"><RequireRole role="admin"><AdminCourierInvoice /></RequireRole></RequirePermission> },
          { path: 'payroll', element: <RequirePermission nav="payroll"><RequireRole role="admin"><AdminPayrollRuns /></RequireRole></RequirePermission> },
          { path: 'payroll/runs/:id', element: <RequirePermission nav="payroll"><RequireRole role="admin"><AdminPayrollRun /></RequireRole></RequirePermission> },
          { path: 'payroll/profiles', element: <RequirePermission nav="pay-profiles"><RequireRole role="admin"><AdminPayProfiles /></RequireRole></RequirePermission> },
          { path: 'payroll/profiles/:adminId', element: <RequirePermission nav="pay-profiles"><RequireRole role="admin"><AdminPayProfile /></RequireRole></RequirePermission> },
          { path: 'payroll/claims', element: <RequirePermission nav="pay-claims"><RequireRole role="admin"><AdminPayrollClaims /></RequireRole></RequirePermission> },
          { path: 'payroll/advances', element: <RequirePermission nav="pay-advances"><RequireRole role="admin"><AdminPayrollAdvances /></RequireRole></RequirePermission> },
          { path: 'payroll/tax', element: <RequirePermission nav="pay-tax"><RequireRole role="admin"><AdminPayrollTax /></RequireRole></RequirePermission> },
          { path: 'payroll/reports', element: <RequirePermission nav="pay-reports"><RequireRole role="admin"><AdminPayrollReports /></RequireRole></RequirePermission> },
          { path: 'statutory-payments', element: <RequirePermission nav="pay-statutory"><RequireRole role="admin"><AdminStatutoryPayments /></RequireRole></RequirePermission> },
          { path: 'statutory-payments/:id', element: <RequirePermission nav="pay-statutory"><RequireRole role="admin"><AdminStatutoryStatement /></RequireRole></RequirePermission> },
          { path: 'my-pay', element: <RequirePermission nav="my-pay"><RequireRole role="admin"><AdminMyPay /></RequireRole></RequirePermission> },
          // A store operator may open their own page (the server refuses anyone else's).
          { path: 'team/:adminId', element: <RequirePermission nav="operations"><RequireRole role="admin"><AdminTeamMember /></RequireRole></RequirePermission> },
          { path: 'fx-settings', element: <RequirePermission nav="fx-settings"><RequireRole role="admin"><AdminFxSettings /></RequireRole></RequirePermission> },
          { path: 'commission-rules', element: <RequirePermission nav="finance"><RequireRole role="admin"><AdminCommissionRules /></RequireRole></RequirePermission> },
          { path: 'announcements',element: <RequirePermission nav="announcements"><RequireRole role="admin"><AdminAnnouncements /></RequireRole></RequirePermission> },
          { path: 'academy',      element: <RequirePermission nav="academy"><RequireRole role="admin"><AdminAcademy /></RequireRole></RequirePermission> },
          { path: 'academy/:courseId', element: <RequirePermission nav="academy"><RequireRole role="admin"><AdminAcademy /></RequireRole></RequirePermission> },
          { path: 'banners',      element: <RequirePermission nav="banners"><AdminBanners /></RequirePermission> },
      { path: 'home-cards',   element: <RequirePermission nav="home-cards"><AdminHomeCards /></RequirePermission> },
          { path: 'faqs',         element: <RequirePermission nav="faqs"><AdminFaqs /></RequirePermission> },
          { path: 'contact',      element: <Navigate to="/admin/messages?tab=contact" replace /> },
          { path: 'chat',         element: <Navigate to="/admin/messages?tab=contact" replace /> },
          { path: 'testimonials', element: <RequirePermission nav="testimonials"><AdminTestimonials /></RequirePermission> },
          { path: 'email-alerts', element: <RequirePermission nav="email-alerts"><AdminEmailAlerts /></RequirePermission> },
          { path: 'config',       element: <RequirePermission nav="config"><RequireRole role="admin"><AdminConfig /></RequireRole></RequirePermission> },
          { path: 'marketing',    element: <RequireRole role="admin"><AdminMarketing /></RequireRole> },
          { path: 'settings',     element: <AdminSettings /> },
          { path: 'collaboration', element: <CollaborationPage /> },
          { path: 'seo',          element: <RequireRole role="admin"><AdminSEO /></RequireRole> },
          { path: 'guides',       element: <RequirePermission nav="guides"><RequireRole role="admin"><AdminGuides /></RequireRole></RequirePermission> },
          { path: 'guides/:id',   element: <RequirePermission nav="guides"><RequireRole role="admin"><AdminGuideEdit /></RequireRole></RequirePermission> },
          { path: 'blog',         element: <RequirePermission nav="blog"><RequireRole role="admin"><AdminGuides kind="post" /></RequireRole></RequirePermission> },
          { path: 'blog/:id',     element: <RequirePermission nav="blog"><RequireRole role="admin"><AdminGuideEdit kind="post" /></RequireRole></RequirePermission> },
          { path: 'careers',      element: <RequirePermission nav="careers"><RequireRole role="admin"><AdminCareers /></RequireRole></RequirePermission> },
          { path: 'seo/integrations/callback', element: <RequirePermission nav="seo"><RequireRole role="admin"><AdminSeoCallback /></RequireRole></RequirePermission> },
          { path: 'ai-studio',    element: <RequirePermission nav="ai-studio"><RequireRole role="admin"><AdminAiStudio /></RequireRole></RequirePermission> },
        ],
      },

      // ── 404 ───────────────────────────────────────────────────────────
      { path: '*', element: <RootStoreRedirect /> },
    ],
  },
]);

// Decided once at module load — the hostname doesn't change without a full
// page reload, so this never needs to be reactive. A `*.edudeen.com`
// subdomain resolves its slug synchronously here; an arbitrary connected
// Custom Domain (`isCustomDomainCandidate`) can't be resolved synchronously
// (it needs a real DNS-backed lookup), so it's routed into the SAME
// storefront tree and resolved asynchronously once mounted — see
// `StorefrontLayout.tsx`.
export const router = (getStoreSlugFromHost() || isCustomDomainCandidate()) ? storefrontRouter : mainRouter;
