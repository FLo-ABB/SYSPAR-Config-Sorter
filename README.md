# SYSPAR Configuration File Sorter

A web-based tool designed to sort SYSPAR configuration files (such as EIO.cfg, PROC.cfg) from ABB robot controllers, making it easier to compare configurations across different robots using standard comparison tools.

## 🔗 Live Tool

Access the tool here: [https://flo-abb.github.io/SYSPAR-Config-Sorter/](https://flo-abb.github.io/SYSPAR-Config-Sorter/)

## 📖 Overview

When comparing SYSPAR configuration files from different robot controllers, the unsorted nature of the configuration can make it difficult to identify actual differences. This tool standardizes the organization of configuration files by applying customizable sorting rules, enabling cleaner and more meaningful comparisons with your preferred diff/comparison tool.

## ⚙️ How It Works

The tool automatically detects all sections in your SYSPAR configuration file (such as EIO_SIGNAL, PROC_SIGNAL, Promia_Robot, etc.) and allows you to configure custom sorting rules for each section independently:

- **Primary Sort** - Choose any detected parameter to sort by
- **Secondary Sort** - Add a second-level sort criteria (optional)
- **Tertiary Sort** - Add a third-level sort criteria (optional)

The tool intelligently handles both numeric and string values, ensuring proper ordering regardless of data type.

## 💡 Common Use Case

A typical scenario is sorting the **EIO_SIGNAL** section in a EIO.cfg file using:
1. **Device** - Groups signals by their associated device
2. **Signal Type** - Orders by signal type (DI, DO, GI, GO)
3. **Mapping** - Sorts by the signal mapping value

However, the tool is flexible and works with any SYSPAR configuration and any combination of fields detected in your config file.

## ✨ Features

- Automatic section and field detection
- Up to 3-level sorting hierarchy per section
- Save/load sorting configurations for reuse
- Download sorted files or copy to clipboard
- Preserves file structure and formatting
- Remove backslashes with carriage returns for cleaner output
