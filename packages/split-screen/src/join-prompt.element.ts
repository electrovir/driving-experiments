import {defineDrivingElement} from '@evir/driving-core';
import {css, html} from 'element-vir';
import {noNativeSpacing, ViraIcon, type ViraIconSvg} from 'vira';

/**
 * Shows how to join as a new local player, with one icon set per kind of device that can still
 * join. Large fills the screen's center for when nobody has joined yet. Otherwise it's a small
 * see-through banner at the top middle.
 */
export const JoinPrompt = defineDrivingElement<{
    iconSets: ReadonlyArray<ReadonlyArray<ViraIconSvg>>;
    isLarge: boolean;
}>()({
    tagName: 'driving-join-prompt',
    hostClasses: {
        'driving-join-prompt-large'({inputs}) {
            return inputs.isLarge;
        },
    },
    styles({hostClasses}) {
        return css`
            :host {
                align-items: center;
                background: rgba(0, 0, 0, 0.4);
                border-radius: 8px;
                color: white;
                display: flex;
                font-size: 20px;
                gap: 8px;
                left: 50%;
                opacity: 0.7;
                padding: 4px 12px;
                pointer-events: none;
                position: absolute;
                top: 8px;
                transform: translateX(-50%);
                white-space: nowrap;
                z-index: 2;
            }

            p {
                ${noNativeSpacing}
            }

            ${ViraIcon} {
                height: 32px;
                width: 32px;
            }

            .separator {
                opacity: 0.6;
            }

            ${hostClasses['driving-join-prompt-large'].selector} {
                background: none;
                font-size: 64px;
                gap: 24px;
                opacity: 1;
                top: 50%;
                transform: translate(-50%, -50%);

                & ${ViraIcon} {
                    height: 112px;
                    width: 112px;
                }
            }
        `;
    },
    render({inputs}) {
        const iconSetTemplates = inputs.iconSets.map((iconSet, index) => {
            const iconTemplates = iconSet.map((icon) => {
                return html`
                    <${ViraIcon.assign({
                        fitContainer: true,
                        icon,
                    })}></${ViraIcon}>
                `;
            });

            return index
                ? html`
                      <span class="separator">/</span>
                      ${iconTemplates}
                  `
                : iconTemplates;
        });

        return html`
            <p>${inputs.isLarge ? 'Press' : 'Join with'}</p>
            ${iconSetTemplates}
        `;
    },
});
