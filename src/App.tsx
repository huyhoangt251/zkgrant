import { Route, Routes } from 'react-router-dom'
import { Layout } from '@/components/Layout'
import Home from '@/pages/Home'
import Marketplace from '@/pages/Marketplace'
import GrantDetails from '@/pages/GrantDetails'
import CreateGrant from '@/pages/CreateGrant'
import Verify from '@/pages/Verify'
import ApplicantDashboard from '@/pages/ApplicantDashboard'
import OrganizerDashboard from '@/pages/OrganizerDashboard'
import Review from '@/pages/Review'
import ProofExplorer from '@/pages/ProofExplorer'
import Transparency from '@/pages/Transparency'
import WalletFunding from '@/pages/WalletFunding'
import Docs from '@/pages/Docs'
import SettingsPage from '@/pages/SettingsPage'
import NotFound from '@/pages/NotFound'

export default function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/grants" element={<Marketplace />} />
        <Route path="/grants/:id" element={<GrantDetails />} />
        <Route path="/create" element={<CreateGrant />} />
        <Route path="/verify" element={<Verify />} />
        <Route path="/verify/:id" element={<Verify />} />
        <Route path="/applicant" element={<ApplicantDashboard />} />
        <Route path="/organizer" element={<OrganizerDashboard />} />
        <Route path="/organizer/review/:id" element={<Review />} />
        <Route path="/proofs" element={<ProofExplorer />} />
        <Route path="/proofs/:proofId" element={<ProofExplorer />} />
        <Route path="/transparency" element={<Transparency />} />
        <Route path="/wallet" element={<WalletFunding />} />
        <Route path="/docs" element={<Docs />} />
        <Route path="/docs/:section" element={<Docs />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Layout>
  )
}
