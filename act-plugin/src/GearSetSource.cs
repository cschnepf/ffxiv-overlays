using System;
using System.IO;
using System.Windows.Forms;
using Newtonsoft.Json.Linq;
using RainbowMage.OverlayPlugin;

namespace GearSetsPlugin
{
    internal sealed class GearSetSource : EventSourceBase
    {
        private const string EventName = "GearSetsChanged";

        private readonly GearSetWatcher _watcher = new(Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments), "My Games", "FINAL FANTASY XIV - A Realm Reborn"));

        public GearSetSource(TinyIoCContainer container) : base(container)
        {
            Name = "Gear Sets";
            RegisterCachedEventType(EventName);
        }

        protected override void Update()
        {
            try
            {
                if (_watcher.ReadIfChanged() is { } sets) DispatchAndCacheEvent(ToEvent(sets));
            }
            catch (IOException)
            {
                // The game is saving the file: the next tick reads it.
            }
        }

        private static JObject ToEvent(GearSets gearSets)
        {
            var sets = new JArray();
            foreach (var set in gearSets.Sets)
                sets.Add(new JObject { ["index"] = set.Index, ["jobId"] = set.JobId, ["items"] = new JArray(set.Items) });
            return new JObject { ["type"] = EventName, ["current"] = gearSets.Current, ["sets"] = sets };
        }

        public override Control? CreateConfigControl() => null;

        public override void LoadConfig(IPluginConfig config)
        {
        }

        public override void SaveConfig(IPluginConfig config)
        {
        }
    }
}
