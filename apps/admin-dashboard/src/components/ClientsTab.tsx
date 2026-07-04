import React from 'react';
import { 
  Button, 
  Card, 
  CardHeader, 
  CardTitle, 
  CardDescription, 
  CardContent, 
  CardFooter,
  Dialog, 
  DialogHeader, 
  DialogTitle, 
  DialogDescription, 
  Label, 
  Input, 
  Skeleton, 
  Tooltip 
} from '@monorepo/ui';
import { Plus, RefreshCw, Trash2, AlertTriangle } from 'lucide-react';
import { ClientApp } from '../types';

interface ClientsTabProps {
  showClientModal: boolean;
  setShowClientModal: (show: boolean) => void;
  newClientSecret: string;
  setNewClientSecret: (secret: string) => void;
  newClientName: string;
  setNewClientName: (name: string) => void;
  newClientId: string;
  setNewClientId: (id: string) => void;
  newRedirectUrls: string;
  setNewRedirectUrls: (urls: string) => void;
  handleCreateClient: (e: React.FormEvent) => void;
  dataLoading: boolean;
  clients: ClientApp[];
  handleRegenerateSecret: (id: string) => void;
  handleDeleteClient: (id: string) => void;
  toast: (msg: any) => void;
}

export function ClientsTab({
  showClientModal,
  setShowClientModal,
  newClientSecret,
  setNewClientSecret,
  newClientName,
  setNewClientName,
  newClientId,
  setNewClientId,
  newRedirectUrls,
  setNewRedirectUrls,
  handleCreateClient,
  dataLoading,
  clients,
  handleRegenerateSecret,
  handleDeleteClient,
  toast,
}: ClientsTabProps) {
  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h3 className="text-sm font-bold text-foreground">Authorized OIDC Client Applications</h3>
        <Button
          onClick={() => { setShowClientModal(true); setNewClientSecret(''); }}
          className="flex items-center gap-1.5 h-9 text-xs transition-all duration-300 hover:scale-[1.03] active:scale-[0.97]"
        >
          <Plus className="h-4 w-4" />
          Add Client App
        </Button>
      </div>

      {/* New Client Creation Modal */}
      <Dialog open={showClientModal} onOpenChange={setShowClientModal}>
        <DialogHeader>
          <DialogTitle>Register Client App</DialogTitle>
          <DialogDescription>Add redirect URLs and client scopes authorization details.</DialogDescription>
        </DialogHeader>
        
        {newClientSecret ? (
          <div className="space-y-4 pt-2">
            <div className="bg-emerald-500/10 border border-emerald-500/30 p-3.5 rounded-lg text-emerald-600 dark:text-emerald-400 text-xs space-y-1">
              <strong>Copy the client secret now!</strong> It is encrypted and will never be shown again.
            </div>
            <div className="space-y-1.5">
              <Label>Client Secret:</Label>
              <code className="block bg-muted/30 border border-border/40 p-3 rounded-lg text-primary font-mono font-bold text-xs break-all select-all">
                {newClientSecret}
              </code>
            </div>
            <Button
              onClick={() => { setShowClientModal(false); setNewClientSecret(''); }}
              className="w-full h-10 text-xs font-bold transition-all duration-300 hover:scale-[1.02] active:scale-[0.98]"
            >
              Done & Close
            </Button>
          </div>
        ) : (
          <form onSubmit={handleCreateClient} className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <Label>Application Name</Label>
              <Input
                type="text"
                placeholder="My Client Application"
                value={newClientName}
                onChange={(e) => setNewClientName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Client ID</Label>
              <Input
                type="text"
                placeholder="unique-client-id"
                value={newClientId}
                onChange={(e) => setNewClientId(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Allowed Redirect URIs (comma-separated)</Label>
              <Input
                type="text"
                placeholder="http://localhost:3000/callback,http://localhost:3001/callback"
                value={newRedirectUrls}
                onChange={(e) => setNewRedirectUrls(e.target.value)}
                required
              />
            </div>
            <div className="flex gap-3 pt-2">
              <Button type="submit" className="flex-1 h-10 text-xs font-bold transition-all duration-300 hover:scale-[1.02] active:scale-[0.98]">Create App</Button>
              <Button type="button" variant="outline" onClick={() => setShowClientModal(false)} className="flex-1 h-10 text-xs font-bold border-border/60 transition-all duration-300 hover:bg-muted/10">Cancel</Button>
            </div>
          </form>
        )}
      </Dialog>

      {/* Client Apps Grid */}
      {dataLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-44 w-full" />
        </div>
      ) : clients.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {clients.map(client => (
            <Card key={client.id} className="bg-card/30 border-border/40 backdrop-blur-md flex flex-col justify-between hover:border-primary/45 hover:scale-[1.02] hover:-translate-y-[2px] hover:shadow-lg hover:shadow-primary/5 transition-all duration-300">
              <CardHeader className="pb-3">
                <CardTitle className="text-xs font-bold text-foreground truncate">{client.client_name}</CardTitle>
                <CardDescription className="text-[10px] font-mono mt-0.5">
                  ID:{" "}
                  <Tooltip content="Click to Copy Client ID" delay={150}>
                    <span 
                      className="text-primary font-bold cursor-pointer hover:underline"
                      onClick={() => {
                        navigator.clipboard.writeText(client.client_id);
                        toast({ description: "Copied Client ID to clipboard", variant: "success" });
                      }}
                    >
                      {client.client_id}
                    </span>
                  </Tooltip>
                </CardDescription>
              </CardHeader>
              
              <CardContent className="space-y-3 pt-0 text-xs flex-1">
                <div className="border-t border-border/10 pt-3 space-y-1">
                  <strong className="block text-[9px] font-bold text-muted-foreground uppercase tracking-wider">Allowed Redirect URLs:</strong>
                  {client.redirect_urls && client.redirect_urls.length > 0 ? (
                    <ul className="list-disc pl-4 text-foreground/80 space-y-1 text-[10px]">
                      {client.redirect_urls.map(url => (
                        <li key={url} className="truncate select-all" title={url}>{url}</li>
                      ))}
                    </ul>
                  ) : (
                    <span className="text-destructive text-[10px] font-bold">No redirect URLs configured.</span>
                  )}
                </div>
              </CardContent>

              <CardFooter className="flex gap-2 pb-4 pt-2 border-t border-border/10">
                <Button
                  onClick={() => handleRegenerateSecret(client.id)}
                  variant="outline"
                  size="sm"
                  className="flex-1 h-8 text-[10px] font-bold border-border/60 hover:bg-primary/10 hover:text-primary transition-all"
                >
                  <RefreshCw className="h-3 w-3 mr-1" />
                  Regen Secret
                </Button>
                <Button
                  onClick={() => handleDeleteClient(client.id)}
                  variant="destructive"
                  size="sm"
                  className="flex-1 h-8 text-[10px] font-bold"
                >
                  <Trash2 className="h-3 w-3 mr-1" />
                  Delete
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="bg-card/30 border-border/40 py-12 text-center max-w-lg mx-auto backdrop-blur-md shadow-lg">
          <CardContent className="space-y-4">
            <AlertTriangle className="h-10 w-10 text-muted-foreground mx-auto" />
            <div className="space-y-1">
              <h3 className="font-bold text-sm">No OIDC Client Applications</h3>
              <p className="text-xs text-muted-foreground">Register your first client credentials to open authentication gateways.</p>
            </div>
            <Button onClick={() => setShowClientModal(true)} size="sm" className="h-9 text-xs">Register App Credentials</Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
