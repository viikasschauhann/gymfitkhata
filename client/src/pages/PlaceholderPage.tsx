import { Link } from 'react-router-dom';
import { ArrowLeft, Construction } from 'lucide-react';

export function PlaceholderPage({ title }: { title: string }) {
  return <section className="placeholder-page"><div className="placeholder-icon"><Construction size={24} /></div><h1>{title}</h1><p>This workspace is being prepared. Member records and financial history will appear here once those features are implemented.</p><Link to="/" className="text-link"><ArrowLeft size={16} /> Back to overview</Link></section>;
}
