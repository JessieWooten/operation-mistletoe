import "./globals.css";
export const metadata = {
  title: "Operation Mistletoe",
  description: "Secret missions from the North Pole",
  robots: { index: false },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
