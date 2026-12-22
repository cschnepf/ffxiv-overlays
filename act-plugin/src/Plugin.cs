using System.Windows.Forms;
using Advanced_Combat_Tracker;
using RainbowMage.OverlayPlugin;

namespace GearSetsPlugin
{
    public sealed class Plugin : IActPluginV1, IOverlayAddonV2
    {
        private Label? _status;

        public void InitPlugin(TabPage pluginScreenSpace, Label pluginStatusText)
        {
            _status = pluginStatusText;
            _status.Text = "Waiting for OverlayPlugin. If this stays, restart ACT.";
            ((TabControl)pluginScreenSpace.Parent).TabPages.Remove(pluginScreenSpace);
        }

        public void DeInitPlugin()
        {
            if (_status is not null) _status.Text = "Off after ACT restarts.";
        }

        // OverlayPlugin calls this from a background thread once every ACT plugin is loaded.
        public void Init()
        {
            var container = Registry.GetContainer();
            container.Resolve<Registry>().StartEventSource(new GearSetSource(container));
            ShowStatus("Sharing your saved gear sets with overlays.");
        }

        private void ShowStatus(string text)
        {
            if (_status is null) return;
            if (_status.InvokeRequired) _status.BeginInvoke(() => _status.Text = text);
            else _status.Text = text;
        }
    }
}
