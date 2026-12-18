using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Collections.Specialized;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Media;
using System.Text;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;

internal static class OrcaNativeHost
{
    private static readonly JavaScriptSerializer Json = new JavaScriptSerializer { MaxJsonLength = 40 * 1024 * 1024 };
    private static readonly ConcurrentQueue<string> Requests = new ConcurrentQueue<string>();
    private static NotifyIcon Icon;
    private static volatile bool Ended;
    private static readonly StreamWriter Output = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false)) { AutoFlush = true };

    [STAThread]
    private static void Main()
    {
        Task.Factory.StartNew(() => {
            var input = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false));
            string line;
            while ((line = input.ReadLine()) != null) Requests.Enqueue(line);
            Ended = true;
        });
        using (var timer = new Timer { Interval = 25 })
        {
            timer.Tick += (sender, args) => {
                string line;
                while (Requests.TryDequeue(out line)) Handle(line);
                if (Ended) Application.ExitThread();
            };
            timer.Start();
            Application.Run();
        }
        if (Icon != null) Icon.Dispose();
    }

    private static void Handle(string line)
    {
        object id = null;
        try
        {
            if (line.Length > 36 * 1024 * 1024) throw new Exception("Native request is too large.");
            var request = Json.Deserialize<Dictionary<string, object>>(line);
            id = request["id"];
            string method = Convert.ToString(request["method"]);
            object value;
            request.TryGetValue("value", out value);
            object result;
            switch (method)
            {
                case "clipboardHasImage": result = Clipboard.ContainsImage(); break;
                case "readClipboardImage":
                    using (Image image = Clipboard.ContainsImage() ? Clipboard.GetImage() : null)
                    {
                        if (image == null) { result = null; break; }
                        if ((long)image.Width * image.Height > 64000000) throw new Exception("Clipboard image is too large.");
                        using (var data = new MemoryStream())
                        {
                            image.Save(data, ImageFormat.Png);
                            if (data.Length > 24 * 1024 * 1024) throw new Exception("Clipboard image is too large.");
                            result = Convert.ToBase64String(data.ToArray());
                        }
                    }
                    break;
                case "writeClipboardImage":
                    string encoded = Convert.ToString(value);
                    if (encoded.Length > 32 * 1024 * 1024) throw new Exception("Clipboard image is too large.");
                    byte[] bytes = Convert.FromBase64String(encoded);
                    using (var data = new MemoryStream(bytes))
                    using (var image = Image.FromStream(data))
                    {
                        if ((long)image.Width * image.Height > 64000000) throw new Exception("Clipboard image is too large.");
                        using (var bitmap = new Bitmap(image)) Clipboard.SetImage(bitmap);
                    }
                    result = null;
                    break;
                case "readClipboardFiles":
                    var files = new List<string>();
                    if (Clipboard.ContainsFileDropList())
                        foreach (string file in Clipboard.GetFileDropList()) { if (files.Count < 256) files.Add(file); }
                    result = files;
                    break;
                case "writeClipboardFile":
                    string target = Convert.ToString(value);
                    if (!Path.IsPathRooted(target) || (!File.Exists(target) && !Directory.Exists(target))) throw new Exception("File not found.");
                    var paths = new StringCollection();
                    paths.Add(target);
                    Clipboard.SetFileDropList(paths);
                    result = new { ok = true };
                    break;
                case "notificationStatus": result = new { supported = true, platform = "win32", requested = true }; break;
                case "notify":
                    var options = value as Dictionary<string, object>;
                    string title = Convert.ToString(options["title"]);
                    string body = Convert.ToString(options["body"]);
                    if (title.Length > 63 || body.Length > 4000) throw new Exception("Notification is too long.");
                    if (Icon == null) Icon = new NotifyIcon { Icon = SystemIcons.Information, Text = "Orca (VS Code)", Visible = true };
                    Icon.ShowBalloonTip(5000, title, body, ToolTipIcon.Info);
                    result = new { delivered = true };
                    break;
                case "dismissNotifications":
                    if (Icon != null) { Icon.Dispose(); Icon = null; }
                    result = new { dismissed = 1 };
                    break;
                case "playNotificationSound": SystemSounds.Asterisk.Play(); result = new { played = true }; break;
                default: throw new Exception("Unknown native operation.");
            }
            Output.WriteLine(Json.Serialize(new { id = id, value = result }));
        }
        catch (Exception)
        {
            Output.WriteLine(Json.Serialize(new { id = id, error = "Windows native operation failed. The clipboard may be busy; try again." }));
        }
        Output.Flush();
    }
}
