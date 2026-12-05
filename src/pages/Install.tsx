import { Card, Header } from '../components/ui';

export default function Install() {
  return (
    <div>
      <Header title="Installera" back="/" />
      <div className="px-5 flex flex-col gap-3">
        <Card className="p-5">
          <div className="font-medium">iPhone (Safari)</div>
          <ol className="text-sm text-muted mt-2 list-decimal pl-5 space-y-1"><li>Öppna activolog.com i Safari.</li><li>Tryck på dela-ikonen.</li><li>Välj ”Lägg till på hemskärmen”.</li></ol>
        </Card>
        <Card className="p-5">
          <div className="font-medium">Android (Chrome)</div>
          <ol className="text-sm text-muted mt-2 list-decimal pl-5 space-y-1"><li>Öppna menyn ⋮.</li><li>Välj ”Installera app” eller ”Lägg till på startskärmen”.</li></ol>
        </Card>
        <p className="text-sm text-muted">Appen startar då i helskärm och livsmedelslistan finns kvar även utan nät.</p>
      </div>
    </div>
  );
}
