import { useState } from 'react';
import { CommandHeader } from './components/CommandHeader';
import { OxygenDropletIcon, PulseIcon, ThermometerIcon } from './components/Icons';
import { PortPickerDialog } from './components/PortPickerDialog';
import { PsiHeroCard } from './components/PsiHeroCard';
import { SafetyBanner } from './components/SafetyBanner';
import { SensorCard } from './components/SensorCard';
import { TelemetryChart } from './components/TelemetryChart';
import { TelemetryTable } from './components/TelemetryTable';
import { WorkerFormDialog } from './components/WorkerFormDialog';
import { WorkerRosterStrip } from './components/WorkerRosterStrip';
import { useTelemetrySession, type RosterItem } from './hooks/useTelemetrySession';

export function App() {
  const session = useTelemetrySession();
  const [isWorkerDialogOpen, setIsWorkerDialogOpen] = useState(false);
  const [editingRosterItem, setEditingRosterItem] = useState<RosterItem | null>(null);

  const selectedNode = session.selectedNode;
  const latest = selectedNode.latest;
  const isStale = session.selectedLinkStatus === 'LOST';
  const hasMultipleNodes = session.rosterItems.length > 1;
  const selectedLabel = `${session.selectedWorkerMeta.name} (#${session.selectedNodeId})`;

  const suggestedNodeId = (() => {
    const used = new Set(session.rosterItems.map((r) => r.nodeId));
    let candidate = 1;
    while (used.has(candidate) && candidate < 255) candidate++;
    return candidate;
  })();

  const hrMeta = (() => {
    if (!latest) return { statusText: 'Menunggu paket...', severity: 'idle' as const };
    if (latest.hr < 40 || latest.hr > 140) {
      return { statusText: 'Kritis Tidak Wajar', severity: 'crit' as const };
    }
    if (latest.hr < 50 || latest.hr > 120) {
      return {
        statusText: latest.hr < 50 ? 'Bradikardia' : 'Takikardia Ringan',
        severity: 'warn' as const,
      };
    }
    return { statusText: 'Rentang Normal', severity: 'safe' as const };
  })();

  const spo2Meta = (() => {
    if (!latest) return { statusText: 'Menunggu paket...', severity: 'idle' as const };
    if (latest.spo2 < 90) return { statusText: 'Hipoksia Kritis (<90%)', severity: 'crit' as const };
    if (latest.spo2 < 95) return { statusText: 'Waspada Perfusi (<95%)', severity: 'warn' as const };
    return { statusText: 'Perfusi Oksigen Baik', severity: 'safe' as const };
  })();

  const tempMeta = (() => {
    if (!latest) return { statusText: 'Menunggu paket...', severity: 'idle' as const };
    if (latest.temp > 38.0) return { statusText: 'Hipertermia Kritis', severity: 'crit' as const };
    if (latest.temp > 37.5) return { statusText: 'Suhu Meningkat', severity: 'warn' as const };
    if (latest.temp < 30.0) {
      return { statusText: 'Sensor Tidak Menempel Kulit', severity: 'warn' as const };
    }
    return { statusText: 'Suhu Kulit Normal', severity: 'safe' as const };
  })();

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink">
      <CommandHeader
        isConnected={session.isConnected}
        isDemoPreview={session.isDemoPreview}
        demoMode={session.demoMode}
        isSerialSupported={session.isSerialSupported}
        linkStatus={session.selectedLinkStatus}
        nodeName={selectedLabel}
        activeWorkerCount={session.rosterItems.length}
        rssi={selectedNode.lastRssi ?? session.lastRssi}
        snr={selectedNode.lastSnr ?? session.lastSnr}
        totalPackets={session.totalPackets}
        elapsedSec={session.selectedElapsedSec}
        connectionError={session.connectionError}
        onConnect={() => {
          void session.connect();
        }}
        onDisconnect={() => {
          void session.disconnect();
        }}
      />

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-4 sm:py-5 space-y-4 sm:space-y-5">
        <SafetyBanner
          isConnected={session.isConnected}
          selectedNodeId={session.selectedNodeId}
          selectedLinkStatus={session.selectedLinkStatus}
          selectedAlarmState={selectedNode.alarmState}
          selectedLatest={latest}
          selectedElapsedSec={session.selectedElapsedSec}
          workers={session.workers}
          globalSafety={session.globalSafety}
          isAudioMuted={session.isAudioMuted}
          onToggleAudio={session.toggleAlarmAudio}
          onFocusNode={session.selectNode}
        />

        <WorkerRosterStrip
          roster={session.rosterItems}
          selectedNodeId={session.selectedNodeId}
          onSelectNode={session.selectNode}
          onAddWorker={() => {
            setEditingRosterItem(null);
            setIsWorkerDialogOpen(true);
          }}
          onEditWorker={(item) => {
            setEditingRosterItem(item);
            setIsWorkerDialogOpen(true);
          }}
        />

        {/* Grid Metrik Asimetris: 5 kolom Hero mPSI / 7 kolom 3 Sensor Vital */}
        <section
          aria-label="Parameter Fisiologis Vital"
          className="grid grid-cols-1 lg:grid-cols-12 gap-4"
        >
          <div className="lg:col-span-5">
            <PsiHeroCard
              psi={latest ? latest.psi : null}
              psiTag={latest ? latest.psiTag : null}
              aiStatus={selectedNode.aiStatus}
              isStale={isStale}
            />
          </div>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <SensorCard
              title="Denyut Jantung"
              icon={<PulseIcon className="w-3.5 h-3.5" />}
              sensorModel="MAX30102"
              value={latest ? String(latest.hr) : '--'}
              unit="BPM"
              targetRange="Target: 60 - 100 BPM"
              statusText={hrMeta.statusText}
              severity={hrMeta.severity}
              isStale={isStale}
            />

            <SensorCard
              title="Saturasi Oksigen"
              icon={<OxygenDropletIcon className="w-3.5 h-3.5" />}
              sensorModel="MAX30102"
              value={latest ? String(latest.spo2) : '--'}
              unit="%"
              targetRange="Aman: >= 95%"
              statusText={spo2Meta.statusText}
              severity={spo2Meta.severity}
              isStale={isStale}
            />

            <SensorCard
              title="Suhu Kulit"
              icon={<ThermometerIcon className="w-3.5 h-3.5" />}
              sensorModel="MCP9808"
              value={latest ? latest.temp.toFixed(1) : '--'}
              unit="°C"
              targetRange="Normal: 30.0 - 36.0°C"
              statusText={tempMeta.statusText}
              severity={tempMeta.severity}
              isStale={isStale}
            />
          </div>
        </section>

        {/* Analitik & Log (Proporsional 50% / 50%) */}
        <section
          aria-label="Tren Telemetri dan Riwayat Transmisi"
          className="grid grid-cols-1 xl:grid-cols-12 gap-4"
        >
          <div className="xl:col-span-6">
            <TelemetryChart
              history={selectedNode.history}
              workerLabel={selectedLabel}
            />
          </div>
          <div className="xl:col-span-6">
            <TelemetryTable
              sessionLog={session.sessionLog}
              selectedNodeId={session.selectedNodeId}
              selectedWorkerName={selectedLabel}
              hasMultipleNodes={hasMultipleNodes}
              onExportCsv={() => {
                session.exportCsv();
              }}
              onClearRows={session.clearSessionLogs}
            />
          </div>
        </section>
      </main>

      <WorkerFormDialog
        isOpen={isWorkerDialogOpen}
        editingItem={editingRosterItem}
        suggestedNodeId={suggestedNodeId}
        onClose={() => setIsWorkerDialogOpen(false)}
        onSave={session.saveWorkerProfile}
        onDelete={session.deleteWorkerProfile}
      />

      <PortPickerDialog
        isOpen={session.isPortPickerOpen}
        ports={session.availablePorts}
        isRefreshing={session.isRefreshingPorts}
        onRefresh={() => {
          void session.refreshPorts();
        }}
        onSelectPort={(portName) => {
          void session.connectToPort(portName);
        }}
        onClose={session.closePortPicker}
      />

      <footer className="border-t border-subtle bg-surface">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-xs text-ink-muted">
          <span>
            SCaDA Command Center • Despro 2 Kelompok 23 DTE FTUI
            {session.autoSavePath ? ` · Auto-save: ${session.autoSavePath}` : ''}
          </span>
          <span className="font-mono">
            LoRa SX1278 433 MHz (SF7/BW125/CR4-5) • Serial 115200 Baud
          </span>
        </div>
      </footer>
    </div>
  );
}
export default App;
