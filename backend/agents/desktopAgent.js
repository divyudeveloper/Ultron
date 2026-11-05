const { exec, spawn } = require("child_process");

function focusApp(processName) {
    return new Promise((resolve) => {
        const ps = `
Add-Type @"
using System;
using System.Runtime.InteropServices;

public static class WindowFocus {
    [DllImport("user32.dll")]
    public static extern bool SetForegroundWindow(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
}
"@

$process = Get-Process -Name "${processName}" -ErrorAction SilentlyContinue |
    Where-Object { $_.MainWindowHandle -ne 0 } |
    Select-Object -First 1

if ($process) {
    [WindowFocus]::ShowWindow($process.MainWindowHandle, 9)
    [WindowFocus]::SetForegroundWindow($process.MainWindowHandle)
    exit 0
}

exit 1
`;

        exec(
            `powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "${ps.replace(/"/g, '\\"')}"`,
            { windowsHide: true },
            (error) => resolve(!error)
        );
    });
}

async function openApp(app) {
    const commands = {
        "calc.exe": ["calc.exe", "CalculatorApp"],
        "notepad.exe": ["notepad.exe", "notepad"],
        "chrome.exe": ["cmd.exe", ["/c", "start", "", "chrome"], "chrome"],
        "code": ["cmd.exe", ["/c", "start", "", "code"], "Code"],
        "whatsapp": ["explorer.exe", ["shell:AppsFolder\5319275A.WhatsAppDesktop_cv1g1gvanyjgm!App"], null]
    };

    const target = commands[app];

    if (!target) {
        return {
            success: false,
            message: "Blocked: untrusted desktop application."
        };
    }

    if (app === "whatsapp") {
        return new Promise((resolve) => {
            exec(
                "powershell.exe -NoProfile -ExecutionPolicy Bypass -Command \"Start-Process 'shell:AppsFolder\\5319275A.WhatsAppDesktop_cv1g1gvanyjgm!App'\"",
                { windowsHide: true },
                (error) => {
                    if (error) {
                        console.error("[ULTRON] WhatsApp launch error:", error);
                        resolve({
                            success: false,
                            message: "WhatsApp launch nahi ho paaya."
                        });
                        return;
                    }

                                        setTimeout(async () => {
                        let focused = false;

                        for (let attempt = 0; attempt < 5; attempt++) {
                            focused = await focusApp("WhatsApp.Root");
                            if (focused) break;
                            await new Promise(resolve => setTimeout(resolve, 700));
                        }

                        resolve({
                            success: focused,
                            message: focused
                                ? "WhatsApp Desktop open karke foreground mein le aaya."
                                : "WhatsApp Desktop launch hua, lekin foreground nahi ho paaya."
                        });
                    }, 2500).unref();
                }
            );
        });
    }
    const command = Array.isArray(target[1])
        ? [target[0], target[1]]
        : [target[0], []];

    const processName = Array.isArray(target[1]) ? target[2] : target[1];

    if (processName && await focusApp(processName)) {
        return {
            success: true,
            message: `${app} already open hai, foreground mein le aaya.`
        };
    }

    return new Promise((resolve) => {
        const child = spawn(command[0], command[1], {
            shell: false,
            detached: true,
            stdio: "ignore",
            windowsHide: true
        });

        child.once("error", (error) => {
            console.error(`[ULTRON] ${app} launch error:`, error);
            resolve({
                success: false,
                message: `${app} could not be launched.`
            });
        });

        child.once("spawn", () => {
            child.unref();

            setTimeout(async () => {
                const focused = await focusApp(processName);

                resolve({
                    success: focused,
                    message: focused
                        ? `${app} open karke foreground mein le aaya.`
                        : `${app} launch hua, lekin foreground nahi ho paaya.`
                });
            }, 1200).unref();
        });
    });
}
async function typeText(text) {
    return new Promise((resolve) => {
        const safeText = String(text || "");

        if (!safeText.trim()) {
            resolve({
                success: false,
                message: "Type karne ke liye text nahi mila."
            });
            return;
        }

        const psCommand = `
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;

public static class UltronType
{
    [DllImport("user32.dll")]
    public static extern IntPtr GetForegroundWindow();

    [DllImport("user32.dll")]
    public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

    [DllImport("user32.dll")]
    public static extern bool SetForegroundWindow(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern void keybd_event(
        byte bVk,
        byte bScan,
        uint dwFlags,
        UIntPtr dwExtraInfo
    );

    public const uint KEYEVENTF_KEYUP = 0x0002;

    public static void PressCtrlV()
    {
        keybd_event(0x11, 0, 0, UIntPtr.Zero);
        keybd_event(0x56, 0, 0, UIntPtr.Zero);

        System.Threading.Thread.Sleep(80);

        keybd_event(0x56, 0, KEYEVENTF_KEYUP, UIntPtr.Zero);
        keybd_event(0x11, 0, KEYEVENTF_KEYUP, UIntPtr.Zero);
    }
}
"@

$hWnd = [UltronType]::GetForegroundWindow()

if ($hWnd -eq [IntPtr]::Zero) {
    Write-Output "NO_FOREGROUND_WINDOW"
    exit
}

[UltronType]::ShowWindow($hWnd, 9) | Out-Null
[UltronType]::SetForegroundWindow($hWnd) | Out-Null

Start-Sleep -Milliseconds 250

Set-Clipboard -Value '${safeText.replace(/'/g, "''")}'

Start-Sleep -Milliseconds 150

[UltronType]::PressCtrlV()

Start-Sleep -Milliseconds 300

Write-Output "TYPE_SUCCESS:CLIPBOARD"
`;

        const tempFile = require("path").join(
            require("os").tmpdir(),
            `ultron-type-${Date.now()}.ps1`
        );

        require("fs").writeFileSync(
            tempFile,
            "\uFEFF" + psCommand,
            "utf8"
        );

        exec(
            `powershell.exe -NoProfile -ExecutionPolicy Bypass -File "${tempFile}"`,
            { timeout: 10000, windowsHide: true },
            (error, stdout, stderr) => {
                try {
                    require("fs").unlinkSync(tempFile);
                } catch {}

                const output = String(stdout || "").trim();

                if (error) {
                    resolve({
                        success: false,
                        message:
                            `Desktop typing failed: ${stderr || error.message}`
                    });
                    return;
                }

                if (output === "TYPE_SUCCESS:CLIPBOARD") {
                    resolve({
                        success: true,
                        message: `Text type kar diya: ${safeText}`
                    });
                    return;
                }

                resolve({
                    success: false,
                    message:
                        `Typing failed: ${output || "Unknown error"}`
                });
            }
        );
    });
}
async function pressKey(key) {
    const keyMap = {
        "enter": 0x0D,
        "tab": 0x09,
        "escape": 0x1B,
        "esc": 0x1B,
        "backspace": 0x08,
        "space": 0x20,
        "delete": 0x2E,
        "up": 0x26,
        "down": 0x28,
        "left": 0x25,
        "right": 0x27
    };

    const shortcutMap = {
        "ctrl+a": [0x11, 0x41],
        "ctrl+c": [0x11, 0x43],
        "ctrl+v": [0x11, 0x56],
        "ctrl+x": [0x11, 0x58],
        "ctrl+w": [0x11, 0x57],
        "ctrl+s": [0x11, 0x53],
        "ctrl+z": [0x11, 0x5A],
        "ctrl+y": [0x11, 0x59],
        "alt+tab": [0x12, 0x09],
        "alt+f4": [0x12, 0x73],
        "shift+tab": [0x10, 0x09]
    };

    const keyName = String(key || "").toLowerCase().trim();

    const sequence = shortcutMap[keyName]
        ? shortcutMap[keyName]
        : keyMap[keyName]
            ? [keyMap[keyName]]
            : null;

    if (!sequence) {
        return {
            success: false,
            message: `Unknown key or shortcut: ${key}`
        };
    }

    const psCommand = `
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;

public static class UltronKeyboard
{
    [DllImport("user32.dll")]
    public static extern void keybd_event(
        byte bVk,
        byte bScan,
        uint dwFlags,
        UIntPtr dwExtraInfo
    );

    public const uint KEYEVENTF_KEYUP = 0x0002;
}
"@

$keys = @(__KEYS__)

foreach ($k in $keys) {
    [UltronKeyboard]::keybd_event(
        [byte]$k,
        0,
        0,
        [UIntPtr]::Zero
    )
}

Start-Sleep -Milliseconds 50

for ($i = $keys.Length - 1; $i -ge 0; $i--) {
    [UltronKeyboard]::keybd_event(
        [byte]$keys[$i],
        0,
        [UltronKeyboard]::KEYEVENTF_KEYUP,
        [UIntPtr]::Zero
    )
}

"KEY_SUCCESS"
`;

    const tempFile = require("path").join(
        require("os").tmpdir(),
        `ultron-key-${Date.now()}.ps1`
    );

    require("fs").writeFileSync(
        tempFile,
        "\uFEFF" + psCommand.replace(
            "__KEYS__",
            sequence.join(",")
        ),
        "utf8"
    );

    return new Promise((resolve) => {
        exec(
            `powershell.exe -NoProfile -ExecutionPolicy Bypass -File "${tempFile}"`,
            (error, stdout, stderr) => {

                try {
                    require("fs").unlinkSync(tempFile);
                } catch {}

                const output = String(stdout || "").trim();

                if (error || output !== "KEY_SUCCESS") {
                    resolve({
                        success: false,
                        message: `Keyboard action failed: ${output || stderr || error?.message || "Unknown error"}`
                    });
                    return;
                }

                resolve({
                    success: true,
                    message: `Keyboard action "${key}" completed successfully`
                });
            }
        );
    });
}
async function executeDesktopAction(action, value = "") {
    switch (action) {
        case "calculator":
            return openApp("calc.exe");

        case "notepad":
            return openApp("notepad.exe");

        case "chrome":
            return openApp("chrome.exe");

        case "vscode":
            return openApp("code");

        case "whatsapp":
            return openApp("whatsapp");

        case "type":
            return typeText(value);

        
        case "clear":
            return clearActiveText();
case "press_key":
            return pressKey(value);

        case "explorer":
            return new Promise((resolve, reject) => {
                const process = spawn("explorer.exe", ["C:\\"]);

                process.on("error", reject);

                process.on("spawn", () => {
                    resolve({
                        success: true,
                        message: "File Explorer opened successfully"
                    });
                });
            });

        default:
            return {
                success: false,
                message: `Unknown desktop action: ${action}`
            };
    }
}


/**
 * Executes a desktop app and verifies that its process becomes active.
 * This is intentionally limited to trusted, predefined shell commands.
 */
async function executeAndVerifyApp(
    shellCommand,
    intent,
    processName,
    appTitle,
    successMessage,
    failureMessage
) {
    const launchMap = {
        "start calc.exe": ["calc.exe", []],
        "start notepad.exe": ["powershell.exe", ["-NoProfile", "-Command", "Start-Process -FilePath notepad.exe"]],
        "start chrome": ["cmd.exe", ["/c", "start", "", "chrome"]],
        "start code": ["cmd.exe", ["/c", "start", "", "code"]],
        'start "" "https://www.youtube.com"': ["cmd.exe", ["/c", "start", "", "https://www.youtube.com"]]
    };

    const target = launchMap[String(shellCommand || "").trim().toLowerCase()];

    if (!target) {
        return {
            status: "error",
            intent,
            success: false,
            verification: "blocked",
            message: failureMessage
        };
    }

    return new Promise((resolve) => {
        let settled = false;
        const finish = (result) => {
            if (!settled) {
                settled = true;
                resolve(result);
            }
        };

        try {
            const child = spawn(target[0], target[1], {
                shell: false,
                detached: target[0] !== "powershell.exe",
                stdio: "ignore",
                windowsHide: target[0] !== "powershell.exe"
            });

            child.once("error", (error) => {
                console.error(`[ULTRON] ${appTitle} launch error:`, error);
                finish({
                    status: "error",
                    intent,
                    success: false,
                    verification: "error",
                    message: failureMessage
                });
            });

            child.once("spawn", async () => {
                if (target[0] === "powershell.exe") {
                    await new Promise((r) => setTimeout(r, 1500));

                    const verification = await verifyProcessRunning(processName);

                    if (!verification.verified) {
                        finish({
                            status: "error",
                            intent,
                            success: false,
                            verification: "not_running",
                            message: failureMessage
                        });
                        return;
                    }
                }

                child.unref?.();

                finish({
                    status: "success",
                    intent,
                    success: true,
                    verification: target[0] === "powershell.exe"
                        ? "verified"
                        : "dispatched",
                    message: successMessage
                });
            });

            setTimeout(() => {
                finish({
                    status: "error",
                    intent,
                    success: false,
                    verification: "timeout",
                    message: `${appTitle} launch timed out.`
                });
            }, 5000).unref();
        } catch (error) {
            console.error(`[ULTRON] ${appTitle} launch error:`, error);
            finish({
                status: "error",
                intent,
                success: false,
                verification: "error",
                message: failureMessage
            });
        }
    });
}
/**
 * Verifies whether a Windows process is currently running.
 * This function ONLY checks process state; it does not launch anything.
 */
async function verifyProcessRunning(processName) {
    return new Promise((resolve) => {
        const safePattern = /^[a-zA-Z0-9._-]+$/;

        if (
            typeof processName !== "string" ||
            !processName ||
            !safePattern.test(processName)
        ) {
            return resolve({
                verified: false,
                processName,
                details: "Invalid or unsafe process name provided."
            });
        }

        const child = spawn(
            "tasklist.exe",
            ["/FI", `IMAGENAME eq ${processName}`, "/NH"],
            {
                shell: false,
                windowsHide: true
            }
        );

        let stdout = "";
        let stderr = "";

        child.stdout?.on("data", (data) => {
            stdout += data.toString();
        });

        child.stderr?.on("data", (data) => {
            stderr += data.toString();
        });

        child.once("error", (error) => {
            resolve({
                verified: false,
                processName,
                details: `Execution Error: ${error.message}`
            });
        });

        child.once("close", (code) => {
            if (stderr) {
                resolve({
                    verified: false,
                    processName,
                    details: `System Error: ${stderr}`
                });
                return;
            }

            const isRunning = stdout
                .toLowerCase()
                .includes(processName.toLowerCase());

            resolve({
                verified: isRunning,
                processName,
                details: isRunning
                    ? "Process is active."
                    : "Process not found in task list."
            });
        });
    });
}

async function getActiveWindow() {
    return new Promise((resolve) => {
        const ps = `
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;

public static class ActiveWindow {
    [DllImport("user32.dll")]
    public static extern IntPtr GetForegroundWindow();

    [DllImport("user32.dll")]
    public static extern uint GetWindowThreadProcessId(
        IntPtr hWnd,
        out uint processId
    );
}
"@

$hWnd = [ActiveWindow]::GetForegroundWindow()

if ($hWnd -eq [IntPtr]::Zero) {
    Write-Output "NO_WINDOW"
    exit
}

[uint32]$pid = 0
[ActiveWindow]::GetWindowThreadProcessId($hWnd, [ref]$pid) | Out-Null

if ($pid -eq 0) {
    Write-Output "NO_PID"
    exit
}

$process = Get-Process -Id $pid -ErrorAction SilentlyContinue

if (-not $process) {
    Write-Output "NO_PROCESS"
    exit
}

Write-Output "$($process.ProcessName)|$($process.Id)"
`;

        const tempFile = require("path").join(
            require("os").tmpdir(),
            `ultron-active-window-${Date.now()}.ps1`
        );

        require("fs").writeFileSync(
            tempFile,
            "\uFEFF" + ps,
            "utf8"
        );

        exec(
            `powershell.exe -NoProfile -ExecutionPolicy Bypass -File "${tempFile}"`,
            { timeout: 5000, windowsHide: true },
            (error, stdout) => {
                try {
                    require("fs").unlinkSync(tempFile);
                } catch {}

                if (error) {
                    resolve(null);
                    return;
                }

                const output = String(stdout || "").trim();

                if (
                    !output ||
                    output === "NO_WINDOW" ||
                    output === "NO_PID" ||
                    output === "NO_PROCESS"
                ) {
                    resolve(null);
                    return;
                }

                const [processName, pid] = output.split("|");

                resolve({
                    processName,
                    pid: Number(pid)
                });
            }
        );
    });
}
async function closeActiveApp() {
    const active = await getActiveWindow();

    if (!active || !active.pid) {
        return {
            success: false,
            message: "Active window nahi mila."
        };
    }

    const blocked = [
        "explorer",
        "powershell",
        "pwsh",
        "cmd",
        "WindowsTerminal",
        "conhost",
        "node"
    ];

    if (blocked.includes(String(active.processName).toLowerCase())) {
        return {
            success: false,
            message: "Ye system window safely close nahi karunga."
        };
    }

    return new Promise((resolve) => {
        exec(
            `taskkill /PID ${active.pid} /F`,
            { windowsHide: true },
            (error) => {
                if (error) {
                    resolve({
                        success: false,
                        message: "Active app close nahi ho paaya."
                    });
                    return;
                }

                resolve({
                    success: true,
                    message: `${active.processName} close kar diya.`
                });
            }
        );
    });
}

async function clearActiveText() {
    const selectAll = await pressKey("ctrl+a");

    if (!selectAll.success) {
        return selectAll;
    }

    await new Promise(resolve => setTimeout(resolve, 100));

    const deleted = await pressKey("delete");

    if (!deleted.success) {
        return deleted;
    }

    return {
        success: true,
        message: "Active app ka text clear kar diya."
    };
}
async function closeAllApps() {
    const processes = [
        "CalculatorApp.exe",
        "notepad.exe",
        "chrome.exe",
        "Code.exe",
        "WhatsApp.Root.exe"
    ];

    const results = await Promise.all(
        processes.map((processName) =>
            new Promise((resolve) => {
                exec(
                    `taskkill /IM "${processName}" /F`,
                    { windowsHide: true },
                    (error) => resolve(!error)
                );
            })
        )
    );

    const closed = results.filter(Boolean).length;

    return {
        success: true,
        message: closed > 0
            ? `${closed} desktop app(s) band kar diye.`
            : "Koi supported desktop app open nahi tha."
    };
}
async function closeApp(app) {
    const processes = {
        calculator: "CalculatorApp.exe",
        calc: "CalculatorApp.exe",
        notepad: "notepad.exe",
        chrome: "chrome.exe",
        vscode: "Code.exe",
        "vs code": "Code.exe",
        explorer: "explorer.exe"
    };

    const processName = processes[String(app || "").trim().toLowerCase()];

    if (!processName) {
        return {
            success: false,
            message: "Blocked: unsupported desktop application."
        };
    }

    return new Promise((resolve) => {
        exec(
            `taskkill /IM "${processName}" /F`,
            { windowsHide: true },
            (error, stdout, stderr) => {
                if (error) {
                    resolve({
                        success: false,
                        message: `${app} close nahi ho paaya.`
                    });
                    return;
                }

                resolve({
                    success: true,
                    message: `${app} close kar diya.`
                });
            }
        );
    });
}

module.exports = {
    openApp,
    closeApp,
    closeAllApps,
    executeDesktopAction,
    verifyProcessRunning,
    executeAndVerifyApp
};




















































