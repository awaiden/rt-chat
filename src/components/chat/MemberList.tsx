import { Crown, Shield } from "lucide-react";

import { cn } from "@/lib/utils";

export interface ChatMember {
  userId: string;
  role: string;
  online: boolean;
  user?: {
    id: string;
    name: string;
    image?: string | null;
  } | null;
}

interface MemberListProps {
  members: ChatMember[];
}

function getInitials(name?: string | null): string {
  if (!name) return "?";
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function MemberRow({ member }: { member: ChatMember }) {
  const displayName = member.user?.name ?? "Unknown";

  return (
    <div
      className={cn(
        "flex items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-muted/50",
        !member.online && "opacity-60",
      )}
    >
      <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary">
        {getInitials(displayName)}
        <span
          className={cn(
            "absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border-2 border-card",
            member.online ? "bg-emerald-500" : "bg-muted-foreground",
          )}
        />
      </div>

      <div className="flex min-w-0 flex-1 items-center gap-1.5">
        <span className="truncate text-sm font-medium">{displayName}</span>
        {member.role === "owner" && (
          <span title="Owner" aria-label="Owner" className="shrink-0 text-amber-500">
            <Crown className="h-3.5 w-3.5" />
          </span>
        )}
        {member.role === "admin" && (
          <span title="Admin" aria-label="Admin" className="shrink-0 text-primary">
            <Shield className="h-3.5 w-3.5" />
          </span>
        )}
      </div>
    </div>
  );
}

export function MemberList({ members }: MemberListProps) {
  const onlineMembers = members.filter((m) => m.online);
  const offlineMembers = members.filter((m) => !m.online);

  return (
    <aside
      aria-label="Members"
      className="flex h-full w-60 shrink-0 flex-col gap-4 overflow-y-auto border-l border-border bg-card p-3 text-card-foreground"
    >
      <div>
        <h2 className="mb-1.5 px-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
          Online — {onlineMembers.length}
        </h2>
        <div className="space-y-0.5">
          {onlineMembers.map((member) => (
            <MemberRow key={member.userId} member={member} />
          ))}
        </div>
      </div>

      {offlineMembers.length > 0 && (
        <div>
          <h2 className="mb-1.5 px-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
            Offline — {offlineMembers.length}
          </h2>
          <div className="space-y-0.5">
            {offlineMembers.map((member) => (
              <MemberRow key={member.userId} member={member} />
            ))}
          </div>
        </div>
      )}
    </aside>
  );
}
