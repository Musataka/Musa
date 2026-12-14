import { useEffect } from 'react'
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Layout } from './components/Layout.jsx'
import { Empty, Icon } from './components/ui.jsx'
import { useI18n } from './i18n/index.jsx'
import { useSession } from './lib/session.jsx'

import Home from './pages/Home.jsx'
import Market from './pages/Market.jsx'
import ProductDetail from './pages/ProductDetail.jsx'
import StorePage from './pages/StorePage.jsx'
import Categories from './pages/Categories.jsx'
import Jobs from './pages/Jobs.jsx'
import JobDetail from './pages/JobDetail.jsx'
import DeliveryPage from './pages/DeliveryPage.jsx'
import Help from './pages/Help.jsx'
import Legal from './pages/Legal.jsx'
import Auth from './pages/Auth.jsx'
import Cart from './pages/Cart.jsx'
import Orders from './pages/Orders.jsx'
import OrderDetail from './pages/OrderDetail.jsx'
import Messages from './pages/Messages.jsx'
import Favorites from './pages/Favorites.jsx'
import Profile from './pages/Profile.jsx'
import Settings from './pages/Settings.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Seller from './pages/Seller.jsx'
import SellerProduct from './pages/SellerProduct.jsx'
import Admin from './pages/Admin.jsx'

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' }) }, [pathname])
  return null
}

function RequireAuth({ children, roles }) {
  const { user, ready } = useSession()
  const { t } = useI18n()
  if (!ready) return null
  if (!user) {
    return (
      <div className="container page">
        <div className="card card-pad" style={{ maxWidth: 520, margin: '40px auto' }}>
          <div className="empty" style={{ border: 0, padding: 10 }}>
            <div className="empty-icon"><Icon name="user" size={24} /></div>
            <h3>{t('common.sign_in_required')}</h3>
            <p>{t('common.sign_in_hint')}</p>
            <Link to="/shiga" className="btn btn-primary mt-2">{t('nav.login')}</Link>
          </div>
        </div>
      </div>
    )
  }
  if (roles && !roles.includes(user.role)) {
    return (
      <div className="container page">
        <Empty icon="shield" title={t('errors.forbidden')} body={t('common.sign_in_hint')}
          action={<Link to="/" className="btn btn-primary">{t('common.go_home')}</Link>} />
      </div>
    )
  }
  return children
}

function NotFound() {
  const { t } = useI18n()
  return (
    <div className="container page">
      <Empty icon="search" title={t('common.page_not_found')} body={t('market.no_results_hint')}
        action={<Link to="/" className="btn btn-primary">{t('common.go_home')}</Link>} />
    </div>
  )
}

export default function App() {
  return (
    <Layout>
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/kasuwa" element={<Market />} />
        <Route path="/kaya/:id" element={<ProductDetail />} />
        <Route path="/shago/:slug" element={<StorePage />} />
        <Route path="/categories" element={<Categories />} />
        <Route path="/ayyuka" element={<Jobs />} />
        <Route path="/ayyuka/:id" element={<JobDetail />} />
        <Route path="/isarwa" element={<DeliveryPage />} />
        <Route path="/taimako" element={<Help />} />
        <Route path="/taimako/:doc" element={<Legal />} />
        <Route path="/shiga" element={<Auth />} />
        <Route path="/cart" element={<RequireAuth><Cart /></RequireAuth>} />
        <Route path="/odana" element={<RequireAuth><Orders /></RequireAuth>} />
        <Route path="/odana/:id" element={<RequireAuth><OrderDetail /></RequireAuth>} />
        <Route path="/sako" element={<RequireAuth><Messages /></RequireAuth>} />
        <Route path="/favorites" element={<RequireAuth><Favorites /></RequireAuth>} />
        <Route path="/profile" element={<RequireAuth><Profile /></RequireAuth>} />
        <Route path="/saituna" element={<RequireAuth><Settings /></RequireAuth>} />
        <Route path="/dashboard" element={<RequireAuth><Dashboard /></RequireAuth>} />
        <Route path="/seller" element={<RequireAuth><Seller /></RequireAuth>} />
        <Route path="/seller/kaya/new" element={<RequireAuth><SellerProduct /></RequireAuth>} />
        <Route path="/seller/kaya/:id" element={<RequireAuth><SellerProduct /></RequireAuth>} />
        <Route path="/admin" element={<RequireAuth roles={['admin', 'support']}><Admin /></RequireAuth>} />
        <Route path="/buɗe-shago" element={<Navigate to="/shiga?role=seller" replace />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Layout>
  )
}
