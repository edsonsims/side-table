import type { LucideIcon } from "lucide-react";
import type { Design } from "./diagram";

export type Link<K extends string> = {
  from: K;
  to: K;
  data: string;
  both: boolean;
};
export type Boundary<S extends string> = {
  id: string;
  name: string;
  icon: LucideIcon;
  members: S[];
  color: string;
  external?: boolean;
};
export type Architecture<S extends string, C extends string> = {
  systems: Record<S, Design & { parts: C[] }>;
  components: Record<C, Design>;
  groups: Boundary<S>[];
  exchanges: Record<string, Link<S> & { label: string; optional?: boolean }>;
  componentLinks: (Link<C> & { edge?: string })[];
  owner: (part: C) => S;
};
