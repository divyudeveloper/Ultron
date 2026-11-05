/**
 * ULTRON Task Planner
 * Supports single-step and multi-step commands.
 */

const MAX_STEPS = 5;

const TASK_PATTERNS = [
    {
        intent: "system_status",
        pattern: /\bsystem\s+(status|info|information)\b/i,
        description: "Check System Status"
    },
    {
        intent: "network_status",
        pattern: /\b(network|internet)\s+(status|connection)\b/i,
        description: "Check Network Status"
    },
    {
        intent: "battery_status",
        pattern: /\bbattery(\s+(status|level))?\b/i,
        description: "Check Battery Status"
    },
    {
        intent: "uptime",
        pattern: /\b(uptime|up\s+time)\b/i,
        description: "Check System Uptime"
    },
    {
        intent: "open_calculator",
        pattern: /\b(calculator|calc)\b/i,
        description: "Open Calculator"
    },
    {
        intent: "open_notepad",
        pattern: /\b(notepad|note\s+pad)\b/i,
        description: "Open Notepad"
    },
    {
        intent: "open_chrome",
        pattern: /\b(chrome|browser)\b/i,
        description: "Open Chrome"
    },
    {
        intent: "open_vscode",
        pattern: /\b(vscode|vs\s+code|visual\s+studio\s+code)\b/i,
        description: "Open VS Code"
    },
    {
        intent: "open_youtube",
        pattern: /\byoutube\b/i,
        description: "Open YouTube"
    }
];

function createStep(intent, description) {
    return {
        id: intent,
        intent,
        description,
        status: "pending"
    };
}

function planTask(command) {
    const text = String(command || "").trim().toLowerCase();

    if (!text) {
        return {
            success: false,
            reason: "empty_command",
            steps: []
        };
    }

    const steps = [];

    for (const task of TASK_PATTERNS) {
        if (task.pattern.test(text)) {
            steps.push(
                createStep(task.intent, task.description)
            );
        }
    }

    steps.sort((a, b) => {
        const taskA = TASK_PATTERNS.find(
            task => task.intent === a.intent
        );

        const taskB = TASK_PATTERNS.find(
            task => task.intent === b.intent
        );

        return text.search(taskA.pattern) - text.search(taskB.pattern);
    });

    if (steps.length === 0) {
        return {
            success: false,
            reason: "no_supported_plan",
            steps: []
        };
    }

    if (steps.length > MAX_STEPS) {
        return {
            success: false,
            reason: "too_many_steps",
            steps: []
        };
    }

    return {
        success: true,
        type: "sequential",
        steps
    };
}

module.exports = {
    planTask
};
