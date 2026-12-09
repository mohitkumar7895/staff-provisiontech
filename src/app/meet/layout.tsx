import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Video Meeting",
  description: "Join your private browser video call directly without registration or app installation.",
  robots: { index: false, follow: false },
};

export default function PublicMeetingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
