import './globals.css';

export const metadata = {
  title: 'Mes tâches',
};

export const viewport = {
  themeColor: '#f5f7fb',
};

export default function RootLayout({ children }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
