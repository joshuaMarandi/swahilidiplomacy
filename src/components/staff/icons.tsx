import {
  CalendarDays, FileText, Frame, Gift, Handshake, History, Inbox, KeyRound, Landmark, Layers, Users, type LucideIcon,
} from "lucide-react";
import type { ModuleConfig } from "@/staff/modules";

export const moduleIcons: Record<ModuleConfig["icon"], LucideIcon> = {
  layers: Layers, calendar: CalendarDays, users: Users, handshake: Handshake, file: FileText, inbox: Inbox,
  key: KeyRound, history: History, landmark: Landmark, gift: Gift, frame: Frame,
};
