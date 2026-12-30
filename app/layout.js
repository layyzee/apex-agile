import './globals.css';

export const metadata = {
  title: 'Apex Agile — Sprint work, without the chip soup',
  description:
    'A calm board, backlog, sprints, reports and docs for Scrum teams, on a ₹0 stack.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
