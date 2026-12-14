import Navbar from '../components/navbar/Navbar';
import Footer from '../components/common/Footer';

export default function MarketplaceLayout({ children }) {
  return (
    <>
      <Navbar />
      {children}
      <Footer />
    </>
  );
}
