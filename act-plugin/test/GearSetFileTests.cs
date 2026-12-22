using Xunit;

namespace GearSetsPlugin.Tests;

public class GearSetFileTests
{
    private static readonly uint[] Gear = [1049249, 1049270, 3, 4, 5, 0, 7, 8, 9, 10, 11, 12, 13, 4542];

    [Fact]
    public void Parse_SavedSet_ReturnsItsJobAndItems()
    {
        var sets = GearSetFile.Parse(GearSetBytes.File(2, (2, 32, true, Gear)))!;

        var set = Assert.Single(sets.Sets);
        Assert.Equal(2, sets.Current);
        Assert.Equal(2, set.Index);
        Assert.Equal(32, set.JobId);
        Assert.Equal(Gear, set.Items);
    }

    [Fact]
    public void Parse_DeletedSet_IsLeftOut()
    {
        var sets = GearSetFile.Parse(GearSetBytes.File(0, (0, 19, true, Gear), (1, 24, false, Gear)))!;

        Assert.Equal(19, Assert.Single(sets.Sets).JobId);
    }

    [Fact]
    public void Parse_LastPossibleSet_IsRead()
    {
        var sets = GearSetFile.Parse(GearSetBytes.File(99, (99, 20, true, Gear)))!;

        Assert.Equal(99, Assert.Single(sets.Sets).Index);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(20)]
    [InlineData(5000)]
    public void Parse_FileTooShort_ReturnsNull(int length)
    {
        Assert.Null(GearSetFile.Parse(new byte[length]));
    }
}
