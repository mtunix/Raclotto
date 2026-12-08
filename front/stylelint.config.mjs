/** @type {import("stylelint").Config} */
export default {
    extends: ["stylelint-config-standard"],
    plugins: ["stylelint-declaration-strict-value"],
    rules: {
        "custom-property-empty-line-before": null,
        "no-descending-specificity": null,
        // Colours, type sizes and radii come from the scales: antd's `--ant-*` or the app's `--rc-*` (tokens.css).
        "color-named": "never",
        "color-no-hex": true,
        "function-disallowed-list": ["rgb", "rgba", "hsl", "hsla", "hwb", "lab", "lch", "oklab", "oklch"],
        "scale-unlimited/declaration-strict-value": [
            ["/color$/", "fill", "stroke", "font-size", "border-radius"],
            {
                expandShorthand: true,
                ignoreValues: {
                    "/color$/": ["currentcolor", "transparent", "inherit"],
                    "fill": ["currentcolor", "none"],
                    "stroke": ["currentcolor", "none"],
                    "font-size": ["inherit", "1em", "0"],
                    "border-radius": ["0", "50%", "inherit"],
                },
            },
        ],
    },
    overrides: [
        {
            files: ["src/tokens.css"],
            rules: {
                "color-no-hex": null,
                "function-disallowed-list": null,
                "scale-unlimited/declaration-strict-value": null,
            },
        },
        {
            files: ["**/*.module.css"],
            rules: {
                "selector-class-pattern": "^([a-z][a-zA-Z0-9]*|ant-[a-z-]+)$",
                "selector-pseudo-class-no-unknown": [true, { ignorePseudoClasses: ["global"] }],
            },
        },
    ],
};
