; Installs for the person who runs it only, so Windows asks for no administrator.
[Setup]
AppId=UltraScraper
AppName=Ultra Scraper
AppVersion={#Version}
DefaultDirName={localappdata}\Programs\Ultra Scraper
DefaultGroupName=Ultra Scraper
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
OutputBaseFilename=Ultra-Scraper-Windows-Setup
SetupIconFile={#Icon}
UninstallDisplayIcon={app}\Ultra Scraper.exe
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
CloseApplications=force
[Tasks]
Name: desktop; Description: "Put an icon on the desktop"
[Files]
Source: "{#Source}\*"; DestDir: "{app}"; Flags: recursesubdirs ignoreversion
[InstallDelete]
Type: filesandordirs; Name: "{app}\_internal"
[Icons]
Name: "{group}\Ultra Scraper"; Filename: "{app}\Ultra Scraper.exe"
Name: "{userdesktop}\Ultra Scraper"; Filename: "{app}\Ultra Scraper.exe"; Tasks: desktop
[Run]
Filename: "{app}\Ultra Scraper.exe"; Description: "Open Ultra Scraper"; Flags: nowait postinstall skipifsilent
