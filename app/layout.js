import './globals.css';

const title = 'Apex Agile — Sprint work, kept calm';
const description =
  'A calm board, backlog, sprints, reports and docs for Scrum teams. Roles, WIP limits and metrics derived from your issues.';

export const metadata = {
  metadataBase: new URL('https://apex-agile.vercel.app'),
  title,
  description,
  applicationName: 'Apex Agile',
  openGraph: { title, description, url: '/', siteName: 'Apex Agile', type: 'website' },
  twitter: { card: 'summary_large_image', title, description },
};

export const viewport = { themeColor: '#5E6AD2' };

export default function RootLayout({ children }) {
  return (
    <html lang="en" data-theme="light">
      <body className="antialiased"><script dangerouslySetInnerHTML={{__html:"try{var t=localStorage.getItem('apex-theme');if(t)document.documentElement.dataset.theme=t}catch(e){}"}} />{children}</body>
    </html>
  );
}
