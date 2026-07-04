import React from 'react';
import { 
  Button, 
  Card, 
  CardHeader, 
  CardTitle, 
  CardDescription, 
  CardContent, 
  Input, 
  Label, 
  Banner 
} from '@monorepo/ui';
import { ShieldAlert } from 'lucide-react';

interface AdminGateProps {
  errorMsg: string;
  setErrorMsg: (msg: string) => void;
  loginEmail: string;
  setLoginEmail: (email: string) => void;
  loginPassword: string;
  setLoginPassword: (password: string) => void;
  authLoading: boolean;
  handleAdminLogin: (e: React.FormEvent) => void;
}

export function AdminGate({
  errorMsg,
  setErrorMsg,
  loginEmail,
  setLoginEmail,
  loginPassword,
  setLoginPassword,
  authLoading,
  handleAdminLogin,
}: AdminGateProps) {
  return (
    <div className="relative flex min-h-screen items-center justify-center p-6 bg-background bg-grid-pattern overflow-hidden">
      <style>{`
        .bg-grid-pattern {
          background-size: 50px 50px;
          background-image: 
            linear-gradient(to right, hsl(var(--border) / 0.15) 1px, transparent 1px),
            linear-gradient(to bottom, hsl(var(--border) / 0.15) 1px, transparent 1px);
        }
      `}</style>
      {/* Glowing Background Orb */}
      <div className="absolute top-1/4 left-1/4 w-[400px] h-[400px] rounded-full bg-primary/5 blur-[100px] pointer-events-none" />
      
      <Card className="w-full max-w-[430px] border-border/40 bg-card/30 shadow-[0_8px_32px_rgba(0,0,0,0.5)] backdrop-blur-xl p-4 relative overflow-hidden">
        {/* Glow stripe on top */}
        <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-primary to-transparent" />
        
        <CardHeader className="text-center space-y-2">
          <div className="mx-auto p-3 bg-primary/10 border border-primary/20 rounded-2xl w-max">
            <ShieldAlert className="h-6 w-6 text-primary" />
          </div>
          <CardTitle className="text-2xl font-extrabold tracking-tight bg-gradient-to-r from-foreground to-foreground/80 bg-clip-text text-transparent pt-2">
            Admin <span className="text-primary font-black">Gate</span>
          </CardTitle>
          <CardDescription className="text-xs text-muted-foreground">
            Authorized admin access to Backendify gateway services
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {errorMsg && (
            <Banner variant="error" onClose={() => setErrorMsg('')} className="animate-pulse">
              {errorMsg}
            </Banner>
          )}

          <form onSubmit={handleAdminLogin} className="space-y-4">
            <div className="space-y-2">
              <Label className="block tracking-widest">Admin Email</Label>
              <Input
                type="email"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label className="block tracking-widest">Master Password</Label>
              <Input
                type="password"
                placeholder="••••••••"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                required
              />
            </div>
            <Button
              type="submit"
              disabled={authLoading}
              className="w-full mt-2 bg-primary hover:bg-primary/95 text-primary-foreground font-bold shadow-lg shadow-primary/20 hover:shadow-primary/30 transition-all duration-300 hover:scale-[1.02] active:scale-[0.98]"
            >
              {authLoading ? 'Verifying Admin...' : 'Authorize Dashboard'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
