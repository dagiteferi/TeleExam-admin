import {
  LayoutDashboard,
  BarChart3,
  Users,
  ShieldCheck,
  Bot,
  BookOpen,
  CreditCard,
  Megaphone,
  Settings,
  Link2,
  GraduationCap,
  Activity,
  Repeat,
} from "lucide-react";
import { NavLink } from "@/components/NavLink";
import { useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarHeader,
  useSidebar,
} from "@/components/ui/sidebar";
import type { Permission } from "@/lib/auth";

interface NavItem {
  title: string;
  url: string;
  icon: React.ElementType;
  permission?: Permission;
  superAdminOnly?: boolean;
}

const navItems: NavItem[] = [
  { title: "Dashboard", url: "/", icon: LayoutDashboard },
  { title: "Payments", url: "/payments", icon: CreditCard, superAdminOnly: true },
  { title: "Announcements", url: "/announcements", icon: Megaphone, superAdminOnly: true },
  { title: "Analytics", url: "/analytics", icon: BarChart3, permission: "view_stats" },
  { title: "Users", url: "/users", icon: Users, permission: "view_users" },
  { title: "Exams", url: "/exams", icon: BookOpen, permission: "manage_content" },
  { title: "Most Repeated", url: "/most-repeated", icon: Repeat, permission: "manage_content" },
  { title: "Admins", url: "/admins", icon: ShieldCheck, superAdminOnly: true },
  { title: "Promo Links", url: "/promo-referrals", icon: Link2, superAdminOnly: true },
  { title: "System Health", url: "/system", icon: Activity, superAdminOnly: true },
  { title: "Settings", url: "/settings", icon: Settings, superAdminOnly: true },
];

export function AppSidebar() {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";
  const { hasPermission, isSuperAdmin } = useAuth();
  const location = useLocation();

  const visibleItems = navItems.filter((item) => {
    if (item.superAdminOnly && !isSuperAdmin) return false;
    if (item.permission && !hasPermission(item.permission)) return false;
    return true;
  });

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="p-4 border-b border-sidebar-border">
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 rounded-lg bg-primary flex items-center justify-center flex-shrink-0">
            <Bot className="h-4 w-4 text-primary-foreground" />
          </div>
          {!collapsed && (
            <span className="font-bold text-base tracking-tight">TeleExam AI</span>
          )}
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Navigation</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {visibleItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton asChild>
                    <NavLink
                      to={item.url}
                      end={item.url === "/"}
                      className="hover:bg-sidebar-accent/50"
                      activeClassName="bg-sidebar-accent text-sidebar-accent-foreground font-medium"
                    >
                      <item.icon className="mr-2 h-4 w-4" />
                      {!collapsed && <span>{item.title}</span>}
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>Grade 12</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton asChild>
                  <NavLink to="/12" className="hover:bg-sidebar-accent/50" activeClassName="bg-sidebar-accent">
                    <GraduationCap className="mr-2 h-4 w-4" />
                    {!collapsed && <span>Grade 12 Panel</span>}
                  </NavLink>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}
