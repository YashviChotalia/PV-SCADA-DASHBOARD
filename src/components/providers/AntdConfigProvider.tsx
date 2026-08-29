'use client';

import React from 'react';
import { ConfigProvider } from 'antd';

export default function AntdConfigProvider({ children }: { children: React.ReactNode }) {
  return (
    <ConfigProvider
      theme={{
        token: {
          colorPrimary:        '#10B981',
          colorSuccess:        '#10B981',
          colorWarning:        '#F59E0B',
          colorError:          '#EF4444',
          colorInfo:           '#10B981',
          colorBgContainer:    '#FFFFFF',
          colorBgBase:         '#F8FAF9',
          colorBorder:         '#E2EFE9',
          colorBorderSecondary:'#D1FAE5',
          colorText:           '#132E24',
          colorTextSecondary:  '#4A6B5D',
          colorTextTertiary:   '#8FAEA1',
          fontFamily:          "'Poppins', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
          borderRadius:        10,
          borderRadiusLG:      14,
          borderRadiusSM:      6,
          fontSize:            14,
          colorFillAlter:      '#F0FDF4',
          boxShadow:           '0 2px 8px rgba(16, 185, 129, 0.06)',
          boxShadowSecondary:  '0 4px 18px rgba(16, 185, 129, 0.08)',
        },
        components: {
          Menu: {
            itemBg:          'transparent',
            itemSelectedBg:  '#ECFDF5',
            itemSelectedColor:'#059669',
            itemHoverBg:     '#F0FDF4',
            itemHoverColor:  '#10B981',
          },
          Table: {
            headerBg:    '#F0FDF4',
            rowHoverBg:  '#ECFDF5',
          },
          Button: {
            colorPrimary:       '#10B981',
            colorPrimaryHover:  '#059669',
            colorPrimaryActive: '#059669',
          },
          Tag: {
            defaultBg:    '#ECFDF5',
            defaultColor: '#059669',
          },
          Select: {
            selectorBg: '#FFFFFF',
          },
          Tooltip: {
            colorBgSpotlight: '#132E24',
          }
        },
      }}
    >
      {children}
    </ConfigProvider>
  );
}
