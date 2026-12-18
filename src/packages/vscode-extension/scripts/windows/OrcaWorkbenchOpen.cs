using System;
using System.Diagnostics;
using System.IO;
using System.Text;

internal static class OrcaWorkbenchOpen
{
    [STAThread]
    private static int Main(string[] args)
    {
        try
        {
            if (args.Length != 6 && args.Length != 7) return 2;
            if (args[0] != "--code" || args[2] != "--scheme" || args[4] != "--path") return 2;
            if (!Path.IsPathRooted(args[1]) || !File.Exists(args[1])) return 2;
            if (args[3] != "vscode" && args[3] != "vscode-insiders") return 2;
            string target = args[5];
            // The slash sentinel keeps drive roots from escaping the closing Windows argument quote.
            if (!target.EndsWith("/", StringComparison.Ordinal)) return 2;
            target = Path.GetFullPath(target.Substring(0, target.Length - 1));
            if (!File.Exists(target) && !Directory.Exists(target)) return 3;
            string encoded = Convert.ToBase64String(Encoding.UTF8.GetBytes(target)).TrimEnd('=').Replace('+', '-').Replace('/', '_');
            string uri = args[3] + "://orca-local.orca-workbench/open?path64=" + encoded;
            if (args.Length == 7)
            {
                if (args[6] != "--print-uri") return 2;
                Console.WriteLine(uri);
                return 0;
            }
            Process.Start(new ProcessStartInfo {
                FileName = args[1],
                Arguments = "--open-url \"" + uri + "\"",
                UseShellExecute = false,
                CreateNoWindow = true,
                WindowStyle = ProcessWindowStyle.Hidden
            });
            return 0;
        }
        catch { return 1; }
    }
}
