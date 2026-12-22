using System;
using System.IO;
using System.Linq;

namespace GearSetsPlugin
{
    public sealed class GearSetWatcher(string gameFolder)
    {
        private (string Path, DateTime SavedAt) _lastRead;

        public GearSets? ReadIfChanged()
        {
            if (!Directory.Exists(gameFolder)) return null;
            // Every character has its own folder, and the game saves the one being played.
            var newest = Directory.GetDirectories(gameFolder, "FFXIV_CHR*")
                .Select(folder => Path.Combine(folder, "GEARSET.DAT"))
                .Where(File.Exists)
                .Select(path => (Path: path, SavedAt: File.GetLastWriteTimeUtc(path)))
                .OrderByDescending(file => file.SavedAt)
                .FirstOrDefault();
            if (newest.Path is null || newest == _lastRead) return null;

            var sets = GearSetFile.Parse(Read(newest.Path));
            if (sets is not null) _lastRead = newest;
            return sets;
        }

        // Sharing everything keeps the game free to save while this reads.
        private static byte[] Read(string path)
        {
            using var file = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
            using var copy = new MemoryStream();
            file.CopyTo(copy);
            return copy.ToArray();
        }
    }
}
