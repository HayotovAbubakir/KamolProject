import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { AppProvider } from './context/AppProvider'
import Layout from './components/Layout'
import Home from './pages/Home'
import About from './pages/About'
import Services from './pages/Services'
import Faq from './pages/Faq'
import Studio from './pages/Studio'
import Projects from './pages/Projects'
import Contact from './pages/Contact'
import Cart from './pages/Cart'
import Profile from './pages/Profile'
import Saved from './pages/Saved'
import Purchases from './pages/Purchases'
import Settings from './pages/Settings'
import Notifications from './pages/Notifications'
import Owner from './pages/Owner'
import OwnerProjectEdit from './pages/OwnerProjectEdit'
import OwnerUserDetail from './pages/OwnerUserDetail'
import OwnerSales from './pages/OwnerSales'
import ProjectDetail from './pages/ProjectDetail'
import Messages from './pages/Messages'

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="about" element={<About />} />
            <Route path="services" element={<Services />} />
            <Route path="faq" element={<Faq />} />
            <Route path="studio" element={<Studio />} />
            <Route path="projects" element={<Projects />} />
            <Route path="projects/:id" element={<ProjectDetail />} />
            <Route path="contact" element={<Contact />} />
            <Route path="cart" element={<Cart />} />
            <Route path="profile" element={<Profile />} />
            <Route path="saved" element={<Saved />} />
            <Route path="purchases" element={<Purchases />} />
            <Route path="settings" element={<Settings />} />
            <Route path="notifications" element={<Notifications />} />
            <Route path="owner" element={<Owner />} />
            <Route path="owner/projects/:id" element={<OwnerProjectEdit />} />
            <Route path="owner/users/:userId" element={<OwnerUserDetail />} />
            <Route path="owner/sales" element={<OwnerSales />} />
            <Route path="messages" element={<Messages />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AppProvider>
  )
}
