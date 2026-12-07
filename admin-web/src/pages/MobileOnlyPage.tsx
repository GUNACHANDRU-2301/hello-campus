import { Smartphone } from "lucide-react";

import { useAuth } from "../auth/AuthContext";
import { StatusPill } from "../components/Feedback";
import { BrandLogo } from "../components/Logo";

export function MobileOnlyPage() {
  const { user, signOut } = useAuth();

  return (
    <div
      data-testid="mobile-only-page"
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
      }}
    >
      <div
        className="hc-card"
        style={{
          width: "100%",
          maxWidth: 460,
          textAlign: "center",
          display: "flex",
          flexDirection: "column",
          gap: 16,
          alignItems: "center",
        }}
      >
        <BrandLogo size={46} />
        <div
          style={{
            width: 54,
            height: 54,
            borderRadius: 14,
            backgroundColor: "var(--hc-accent-subtle)",
            color: "var(--hc-accent-text)",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Smartphone size={26} />
        </div>

        <h1 style={{ margin: 0, fontSize: 22 }}>Please use the mobile app</h1>
        <p
          style={{
            margin: 0,
            fontSize: 14,
            color: "var(--hc-text-secondary)",
            lineHeight: 1.55,
          }}
        >
          Your account ({user?.email}) has role{" "}
          <StatusPill label={user?.roles.join(", ") || "Member"} />. The Hello
          Campus Web Admin Portal is restricted to Super Admin, College Admin,
          and HOD roles.
        </p>

        <button
          type="button"
          data-testid="mobile-only-signout"
          className="hc-btn hc-btn-primary"
          onClick={() => void signOut()}
        >
          Sign Out
        </button>
      </div>
    </div>
  );
}
