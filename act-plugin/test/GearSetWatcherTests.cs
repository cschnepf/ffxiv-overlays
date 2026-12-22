using Xunit;

namespace GearSetsPlugin.Tests;

public sealed class GearSetWatcherTests : IDisposable
{
    private readonly string _folder = Directory.CreateTempSubdirectory("gear-sets-").FullName;
    private readonly DateTime _start = new(2026, 12, 21, 12, 0, 0, DateTimeKind.Utc);

    public void Dispose() => Directory.Delete(_folder, recursive: true);

    private string Save(string character, byte job, int minutes)
    {
        var folder = Directory.CreateDirectory(Path.Combine(_folder, character)).FullName;
        var path = Path.Combine(folder, "GEARSET.DAT");
        File.WriteAllBytes(path, GearSetBytes.File(0, (0, job, true, [1, 2, 3])));
        File.SetLastWriteTimeUtc(path, _start.AddMinutes(minutes));
        return path;
    }

    private static int? JobOf(GearSets? sets) => sets?.Sets.Single().JobId;

    [Fact]
    public void ReadIfChanged_NoGameFolder_ReturnsNull()
    {
        Assert.Null(new GearSetWatcher(Path.Combine(_folder, "missing")).ReadIfChanged());
    }

    [Fact]
    public void ReadIfChanged_NothingSavedYet_ReturnsNull()
    {
        Assert.Null(new GearSetWatcher(_folder).ReadIfChanged());
    }

    [Fact]
    public void ReadIfChanged_UnchangedFile_IsReadOnce()
    {
        Save("FFXIV_CHR1", 19, 0);
        var watcher = new GearSetWatcher(_folder);

        Assert.Equal(19, JobOf(watcher.ReadIfChanged()));
        Assert.Null(watcher.ReadIfChanged());
    }

    [Fact]
    public void ReadIfChanged_FileSavedAgain_IsReadAgain()
    {
        Save("FFXIV_CHR1", 19, 0);
        var watcher = new GearSetWatcher(_folder);
        watcher.ReadIfChanged();

        Save("FFXIV_CHR1", 32, 1);

        Assert.Equal(32, JobOf(watcher.ReadIfChanged()));
    }

    [Fact]
    public void ReadIfChanged_SeveralCharacters_ReadsTheLastPlayed()
    {
        Save("FFXIV_CHR1", 19, 5);
        Save("FFXIV_CHR2", 32, 0);
        Save("backup", 20, 9);

        Assert.Equal(19, JobOf(new GearSetWatcher(_folder).ReadIfChanged()));
    }

    [Fact]
    public void ReadIfChanged_HalfWrittenFile_IsTriedAgain()
    {
        var path = Save("FFXIV_CHR1", 19, 0);
        var whole = File.ReadAllBytes(path);
        File.WriteAllBytes(path, whole[..100]);
        File.SetLastWriteTimeUtc(path, _start);
        var watcher = new GearSetWatcher(_folder);
        Assert.Null(watcher.ReadIfChanged());

        File.WriteAllBytes(path, whole);
        File.SetLastWriteTimeUtc(path, _start);

        Assert.Equal(19, JobOf(watcher.ReadIfChanged()));
    }

    [Fact]
    public void ReadIfChanged_WhileTheGameHasTheFileOpen_StillReads()
    {
        var path = Save("FFXIV_CHR1", 19, 0);
        using var game = new FileStream(path, FileMode.Open, FileAccess.ReadWrite, FileShare.ReadWrite);

        Assert.Equal(19, JobOf(new GearSetWatcher(_folder).ReadIfChanged()));
    }
}
