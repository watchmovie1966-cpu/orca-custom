using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Xml;
using Microsoft.Win32;
using Windows.UI.Notifications;

internal static class OrcaNotifications
{
    private static string AppId;
    private static ToastNotifier Notifier;
    private static string Scheme;
    private static readonly Dictionary<string, ToastNotification> Active = new Dictionary<string, ToastNotification>();

    internal static void Configure(Dictionary<string, object> options)
    {
        string appId = Convert.ToString(options["appId"]);
        if (AppId == appId && Notifier != null) return;
        if (!System.Text.RegularExpressions.Regex.IsMatch(appId, @"^Orca\.Workbench\.[a-f0-9]{16}$"))
            throw new Exception("Invalid notification identity.");
        string editorPath = Convert.ToString(options["editorPath"]);
        if (!Path.IsPathRooted(editorPath) || !File.Exists(editorPath)) throw new Exception("Editor not found.");
        string displayName = Convert.ToString(options["displayName"]);
        if (displayName.Length > 100) throw new Exception("Invalid notification name.");
        string scheme = Convert.ToString(options["scheme"]);
        if (!System.Text.RegularExpressions.Regex.IsMatch(scheme, @"^[a-z][a-z0-9+.-]{1,63}$"))
            throw new Exception("Invalid editor protocol.");
        using (var registration = Registry.CurrentUser.CreateSubKey(@"Software\Classes\AppUserModelId\" + appId))
        {
            registration.SetValue("DisplayName", displayName, RegistryValueKind.String);
            // Protocol activation keeps individual toasts clickable after the helper exits.
            registration.SetValue("CustomActivator", "{B6DC92BF-C5DC-4F33-95E9-C494BF4B945F}", RegistryValueKind.String);
        }
        Marshal.ThrowExceptionForHR(SetCurrentProcessExplicitAppUserModelID(appId));
        Notifier = ToastNotificationManager.CreateToastNotifier(appId);
        AppId = appId;
        Scheme = scheme;
    }

    internal static object Status()
    {
        if (Notifier == null) throw new Exception("Notifications are not configured.");
        return new { supported = true, platform = "win32", requested = true, setting = ReadSetting().ToString(), appId = AppId };
    }

    private static NotificationSetting ReadSetting()
    {
        try { return Notifier.Setting; }
        catch (Exception error)
        {
            if (error.HResult != unchecked((int)0x80070490)) throw;
            // Windows needs a first submission before a new sender can query its settings.
            var content = new Windows.Data.Xml.Dom.XmlDocument();
            content.LoadXml("<toast><visual><binding template=\"ToastGeneric\"><text>Orca</text></binding></visual><audio silent=\"true\"/></toast>");
            var registration = new ToastNotification(content);
            registration.SuppressPopup = true;
            registration.Tag = "initialize";
            registration.Group = "orca-vscode-init";
            registration.ExpirationTime = DateTimeOffset.Now.AddSeconds(15);
            Notifier.Show(registration);
            ToastNotificationManager.History.Remove(registration.Tag, registration.Group, AppId);
            return Notifier.Setting;
        }
    }

    internal static object Show(Dictionary<string, object> options)
    {
        if (Notifier == null) throw new Exception("Notifications are not configured.");
        string title = Convert.ToString(options["title"]);
        string body = Convert.ToString(options["body"]);
        string launch = Convert.ToString(options["activationUri"]);
        string tag = Convert.ToString(options["tag"]);
        if (title.Length > 63 || body.Length > 4000 || launch.Length > 8192 || tag.Length > 16)
            throw new Exception("Notification is too long.");
        Uri uri;
        if (!Uri.TryCreate(launch, UriKind.Absolute, out uri) || uri.Scheme != Scheme)
            throw new Exception("Invalid notification activation URI.");
        if (ReadSetting() != NotificationSetting.Enabled)
            return new { delivered = false, reason = "blocked-by-system" };
        var document = new XmlDocument();
        var toast = document.CreateElement("toast");
        toast.SetAttribute("activationType", "protocol");
        toast.SetAttribute("launch", launch);
        document.AppendChild(toast);
        var visual = document.CreateElement("visual");
        toast.AppendChild(visual);
        var binding = document.CreateElement("binding");
        binding.SetAttribute("template", "ToastGeneric");
        visual.AppendChild(binding);
        foreach (string text in new [] { title, body })
        {
            var node = document.CreateElement("text");
            node.InnerText = text;
            binding.AppendChild(node);
        }
        var audio = document.CreateElement("audio");
        audio.SetAttribute("silent", "true");
        toast.AppendChild(audio);
        var content = new Windows.Data.Xml.Dom.XmlDocument();
        content.LoadXml(document.OuterXml);
        var notification = new ToastNotification(content);
        notification.Tag = tag;
        notification.Group = "orca-vscode";
        notification.ExpirationTime = DateTimeOffset.Now.AddDays(7);
        Notifier.Show(notification);
        if (Active.Count >= 256) Active.Clear();
        Active[tag] = notification;
        return new { delivered = true };
    }

    internal static object Dismiss()
    {
        foreach (var notification in Active.Values) Notifier.Hide(notification);
        int count = Active.Count;
        Active.Clear();
        return new { dismissed = count };
    }

    [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
    private static extern int SetCurrentProcessExplicitAppUserModelID(string appId);
}
