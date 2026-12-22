using System;
using System.Collections.Generic;
using System.Linq;

namespace GearSetsPlugin
{
    public sealed class GearSet(int index, int jobId, uint[] items)
    {
        public int Index { get; } = index;
        public int JobId { get; } = jobId;
        public uint[] Items { get; } = items;
    }

    public sealed class GearSets(int current, IReadOnlyList<GearSet> sets)
    {
        public int Current { get; } = current;
        public IReadOnlyList<GearSet> Sets { get; } = sets;
    }

    // The game does not document this layout. github.com/redstrate/physis has another reader for it.
    public static class GearSetFile
    {
        private const int CurrentSetOffset = 18;
        private const int FirstSetOffset = 21;
        private const int SetSize = 452;
        private const int SetCount = 100;
        private const int JobOffset = 0x31;
        private const int FlagsOffset = 0x37;
        private const int ItemsOffset = 0x38;
        private const int ItemSize = 28;
        private const int ItemCount = 14;
        private const byte ExistsFlag = 1;
        private const byte Mask = 0x73;

        public static GearSets? Parse(byte[] file)
        {
            if (file.Length < FirstSetOffset + SetSize * SetCount) return null;
            var content = Array.ConvertAll(file, b => (byte)(b ^ Mask));
            var sets = Enumerable.Range(0, SetCount)
                .Where(index => (content[OffsetOf(index) + FlagsOffset] & ExistsFlag) != 0)
                .Select(index => new GearSet(index, content[OffsetOf(index) + JobOffset], ItemsOf(content, index)));
            return new GearSets(content[CurrentSetOffset], sets.ToList());
        }

        private static int OffsetOf(int index) => FirstSetOffset + index * SetSize;

        private static uint[] ItemsOf(byte[] content, int index) =>
            Enumerable.Range(0, ItemCount)
                .Select(slot => BitConverter.ToUInt32(content, OffsetOf(index) + ItemsOffset + slot * ItemSize))
                .ToArray();
    }
}
