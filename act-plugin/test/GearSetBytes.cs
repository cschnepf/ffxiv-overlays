using System.Text;

namespace GearSetsPlugin.Tests;

internal static class GearSetBytes
{
    private const int HeaderSize = 17;
    private const int EntrySize = 452;

    public static byte[] File(byte current, params (int Index, byte Job, bool Exists, uint[] Items)[] sets)
    {
        var content = new byte[4 + 101 * EntrySize + 20];
        content[1] = current;
        foreach (var (index, job, exists, items) in sets)
        {
            var entry = content.AsSpan(4 + index * EntrySize, EntrySize);
            entry[0] = (byte)index;
            Encoding.UTF8.GetBytes("My set", entry[1..]);
            entry[0x31] = job;
            entry[0x37] = (byte)(exists ? 0x19 : 0x18);
            for (var slot = 0; slot < items.Length; slot++) BitConverter.TryWriteBytes(entry[(56 + slot * 28)..], items[slot]);
        }
        return [.. new byte[HeaderSize], .. content.Select(b => (byte)(b ^ 0x73))];
    }
}
