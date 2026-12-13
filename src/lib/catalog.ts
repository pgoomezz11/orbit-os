// ORBIT product catalogue. Prices are fictional business assumptions.
// Seeded into the `product` table; edit here and re-run `npm run db:seed`.
export type Division = "academy" | "connect" | "tools";

export interface Product {
  id: string;
  division: Division;
  name: string;
  category: string;
  price: number;
  billing: "one_off" | "monthly";
}

export const PRODUCTS: Product[] = [
  { id: "ACA-AIF", division: "academy", name: "AI Fundamentals", category: "Artificial Intelligence", price: 49, billing: "one_off" },
  { id: "ACA-AAM", division: "academy", name: "AI Automation Masterclass", category: "Artificial Intelligence", price: 129, billing: "one_off" },
  { id: "ACA-BFS", division: "academy", name: "Build Your First Startup", category: "Entrepreneurship", price: 199, billing: "one_off" },
  { id: "ACA-DAB", division: "academy", name: "Data Analytics Bootcamp", category: "Data", price: 249, billing: "one_off" },
  { id: "ACA-DBS", division: "academy", name: "Digital Business Strategy", category: "Business", price: 149, billing: "one_off" },
  { id: "ACA-NCD", division: "academy", name: "No-Code Development", category: "Development", price: 89, billing: "one_off" },
  { id: "CON-FMU", division: "connect", name: "Founder Meetup", category: "Meetup", price: 19, billing: "one_off" },
  { id: "CON-ANN", division: "connect", name: "AI Networking Night", category: "Networking", price: 29, billing: "one_off" },
  { id: "CON-SWK", division: "connect", name: "Startup Weekend", category: "Workshop", price: 79, billing: "one_off" },
  { id: "CON-OIS", division: "connect", name: "ORBIT Innovation Summit", category: "Conference", price: 149, billing: "one_off" },
  { id: "CON-INE", division: "connect", name: "Investor Networking Experience", category: "Networking", price: 199, billing: "one_off" },
  { id: "CON-PFD", division: "connect", name: "Private Founder Dinner", category: "Exclusive", price: 249, billing: "one_off" },
  { id: "TOO-WSP", division: "tools", name: "ORBIT Workspace", category: "Productivity", price: 12, billing: "monthly" },
  { id: "TOO-APT", division: "tools", name: "AI Productivity Toolkit", category: "Artificial Intelligence", price: 19, billing: "monthly" },
  { id: "TOO-SRL", division: "tools", name: "Startup Resource Library", category: "Resources", price: 9, billing: "monthly" },
  { id: "TOO-FPT", division: "tools", name: "Founder Pro Toolkit", category: "Productivity", price: 39, billing: "monthly" },
];

export const DIVISION_LABEL: Record<Division, string> = {
  academy: "Academy",
  connect: "Connect",
  tools: "Tools",
};
