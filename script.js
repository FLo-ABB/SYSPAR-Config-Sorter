// Global state
let currentFileContent = '';
let parsedData = {};
let availableFields = {};
let sectionOrder = [];
let fileSignature = null; // Store the signature from the original file
let fileHeader = ''; // Store the header from the original file

// Utility function to extract parameter value from a config line
function extractValue(line, param) {
    const regex = new RegExp(`-${param}\\s+"([^"]*)"`, 'i');
    const match = line.match(regex);
    return match ? match[1] : '';
}

// Utility function to check if a line is a parameter line
function isParameterLine(line) {
    return line.trim().startsWith('-');
}

// Extract entry identifier (name, status, signal, etc.)
function extractEntryIdentifier(line, paramName) {
    return extractValue(line, paramName) || line.trim();
}

// Extract all parameter names from a line
function extractAllParameterNames(line) {
    const params = [];
    const regex = /-([A-Za-z]\w*)(?:\s+"[^"]*")?/g;
    let match;
    while ((match = regex.exec(line)) !== null) {
        params.push(match[1]);
    }
    return params;
}

// Parse configuration file into structured data
function parseConfig(content) {
    const lines = content.split('\n');
    const sections = {};
    const fieldsPerSection = {};
    const sectionOrder = [];
    let currentSection = null;
    let currentEntry = null;
    let currentEntryLines = [];
    let skipHeader = true;
    let signature = null;
    let header = ''; // Will be populated from the file

    for (let i = 0; i < lines.length; i++) {
        let line = lines[i];
        const trimmedLine = line.trim();

        // Capture header line (supports various CONFIG file formats with :CFG pattern)
        if (/:\s*CFG/i.test(trimmedLine)) {
            header = trimmedLine;
            skipHeader = true;
            continue;
        }

        // Check for signature line at the end
        if (trimmedLine.startsWith('#CTRL_SIGNATURE:')) {
            signature = trimmedLine;
            continue;
        }

        // Skip the header line and initial comment
        if (skipHeader && (trimmedLine === '' || trimmedLine.startsWith('#') || /:\s*CFG/i.test(trimmedLine))) {
            if (trimmedLine && !trimmedLine.startsWith('#') && !/:\s*CFG/i.test(trimmedLine)) {
                skipHeader = false;
            }
            continue;
        }
        skipHeader = false;

        // Check if this is a section header (must not contain :: to avoid catching config format line)
        if (trimmedLine.endsWith(':') && !trimmedLine.startsWith('#') && !trimmedLine.startsWith('-') && !trimmedLine.includes('::')) {
            // Save previous entry
            if (currentEntry && currentEntryLines.length > 0) {
                if (!sections[currentSection]) {
                    sections[currentSection] = [];
                }
                sections[currentSection].push({
                    name: currentEntry,
                    lines: currentEntryLines
                });
            }

            currentSection = trimmedLine.slice(0, -1); // Remove trailing ':'
            if (!sections[currentSection]) {
                sectionOrder.push(currentSection);
                sections[currentSection] = [];
                fieldsPerSection[currentSection] = new Set();
            }
            currentEntry = null;
            currentEntryLines = [];
        } else if (currentSection && trimmedLine.startsWith('-')) {
            // Check if this is part of a continued entry (previous line ends with \)
            const isContinuation = currentEntryLines.length > 0 && currentEntryLines[currentEntryLines.length - 1].trim().endsWith('\\');
            const firstParam = trimmedLine.match(/-(\w+)/);

            if (!currentEntry || !isContinuation) {
                // Save previous entry
                if (currentEntry && currentEntryLines.length > 0) {
                    sections[currentSection].push({
                        name: currentEntry,
                        lines: currentEntryLines
                    });
                }

                // Start new entry
                currentEntry = extractEntryIdentifier(line, firstParam ? firstParam[1] : 'Name');
                currentEntryLines = [line];
            } else {
                // Add to current entry (continuation line)
                currentEntryLines.push(line);
            }

            // Extract all parameter names from this line
            if (currentSection) {
                extractAllParameterNames(line).forEach(param => {
                    fieldsPerSection[currentSection].add(param);
                });
            }
        } else if (currentSection && currentEntry && isParameterLine(trimmedLine)) {
            // Add to current entry
            currentEntryLines.push(line);
            // Extract all parameter names from this line
            if (currentSection) {
                extractAllParameterNames(line).forEach(param => {
                    fieldsPerSection[currentSection].add(param);
                });
            }
        } else if (currentSection && currentEntry && (trimmedLine === '' || trimmedLine.startsWith('#'))) {
            // End of entry or comment
            if (trimmedLine === '') {
                currentEntryLines.push(line);
            }
        } else if (currentSection && !trimmedLine.startsWith('-') && trimmedLine) {
            // Section header or break
            if (trimmedLine.startsWith('#')) {
                // Comment line, could be end of section
                if (currentEntry && currentEntryLines.length > 0) {
                    sections[currentSection].push({
                        name: currentEntry,
                        lines: currentEntryLines
                    });
                    currentEntry = null;
                    currentEntryLines = [];
                }
            }
        }
    }

    // Save last entry
    if (currentEntry && currentEntryLines.length > 0) {
        sections[currentSection].push({
            name: currentEntry,
            lines: currentEntryLines
        });
    }

    // Convert Sets to Arrays and lowercase (preserve order from file)
    const fieldsFormatted = {};
    for (let section in fieldsPerSection) {
        fieldsFormatted[section] = Array.from(fieldsPerSection[section])
            .map(f => f.toLowerCase());
    }

    return { sections, fields: fieldsFormatted, sectionOrder, signature, header };
}

// Generate dynamic configuration UI
function generateConfigUI(fields) {
    const container = document.getElementById('configContainer');
    container.innerHTML = '';

    // Sort sections alphabetically
    const sections = Object.keys(fields).sort();

    if (sections.length === 0) {
        container.innerHTML = '<p style="grid-column: 1 / -1; text-align: center; color: #999;">No sections found in file</p>';
        return;
    }

    sections.forEach(section => {
        const fieldList = fields[section] || [];

        const configGroup = document.createElement('div');
        configGroup.className = 'config-group';

        const title = document.createElement('h3');
        title.textContent = section;
        configGroup.appendChild(title);

        const label = document.createElement('label');
        label.textContent = 'Sort by:';
        configGroup.appendChild(label);

        const select = document.createElement('select');
        select.id = `config_${section}`;
        select.className = 'sort-select';

        // Add all detected fields as sort options
        fieldList.forEach(field => {
            const option = document.createElement('option');
            option.value = field;
            option.textContent = field;
            select.appendChild(option);
        });

        configGroup.appendChild(select);

        // Add secondary sort dropdown
        const labelSecondary = document.createElement('label');
        labelSecondary.textContent = 'Then by:';
        labelSecondary.style.marginTop = '10px';
        configGroup.appendChild(labelSecondary);

        const selectSecondary = document.createElement('select');
        selectSecondary.id = `config_${section}_secondary`;
        selectSecondary.className = 'sort-select';

        // Add "None" option first
        const noneOption = document.createElement('option');
        noneOption.value = '';
        noneOption.textContent = '(none)';
        selectSecondary.appendChild(noneOption);

        // Add all detected fields as secondary sort options
        fieldList.forEach(field => {
            const option = document.createElement('option');
            option.value = field;
            option.textContent = field;
            selectSecondary.appendChild(option);
        });

        configGroup.appendChild(selectSecondary);

        // Add tertiary sort dropdown
        const labelTertiary = document.createElement('label');
        labelTertiary.textContent = 'Then by:';
        labelTertiary.style.marginTop = '10px';
        configGroup.appendChild(labelTertiary);

        const selectTertiary = document.createElement('select');
        selectTertiary.id = `config_${section}_tertiary`;
        selectTertiary.className = 'sort-select';

        // Add "None" option first
        const noneTertiaryOption = document.createElement('option');
        noneTertiaryOption.value = '';
        noneTertiaryOption.textContent = '(none)';
        selectTertiary.appendChild(noneTertiaryOption);

        // Add all detected fields as tertiary sort options
        fieldList.forEach(field => {
            const option = document.createElement('option');
            option.value = field;
            option.textContent = field;
            selectTertiary.appendChild(option);
        });

        configGroup.appendChild(selectTertiary);
        container.appendChild(configGroup);
    });
}

// Smart comparison that handles both numeric and string values
function smartCompare(a, b) {
    // Check if both values are numeric
    const numA = parseFloat(a);
    const numB = parseFloat(b);

    // If both are valid numbers, compare numerically
    if (!isNaN(numA) && !isNaN(numB) && a.trim() !== '' && b.trim() !== '') {
        return numA - numB;
    }

    // Otherwise, compare as strings
    return a.localeCompare(b);
}

// Sort entries based on the selected criteria
function sortEntries(section, entries, sortBy, secondarySortBy, tertiarySortBy) {
    const sortedEntries = [...entries];

    sortedEntries.sort((a, b) => {
        let valueA, valueB;

        // Primary sort
        if (sortBy === 'name') {
            valueA = a.name.toLowerCase();
            valueB = b.name.toLowerCase();
        } else {
            // Dynamically get the field value by trying common capitalizations
            valueA = extractValueFromEntry(a, sortBy).toLowerCase();
            valueB = extractValueFromEntry(b, sortBy).toLowerCase();
        }

        // If primary values are equal, try secondary sort
        if (valueA === valueB && secondarySortBy) {
            let secondaryA, secondaryB;

            if (secondarySortBy === 'name') {
                secondaryA = a.name.toLowerCase();
                secondaryB = b.name.toLowerCase();
            } else {
                secondaryA = extractValueFromEntry(a, secondarySortBy).toLowerCase();
                secondaryB = extractValueFromEntry(b, secondarySortBy).toLowerCase();
            }

            // If secondary values are also equal, try tertiary sort
            if (secondaryA === secondaryB && tertiarySortBy) {
                let tertiaryA, tertiaryB;

                if (tertiarySortBy === 'name') {
                    tertiaryA = a.name.toLowerCase();
                    tertiaryB = b.name.toLowerCase();
                } else {
                    tertiaryA = extractValueFromEntry(a, tertiarySortBy).toLowerCase();
                    tertiaryB = extractValueFromEntry(b, tertiarySortBy).toLowerCase();
                }

                // If tertiary values are also equal, fall back to name
                if (tertiaryA === tertiaryB) {
                    return smartCompare(a.name.toLowerCase(), b.name.toLowerCase());
                }

                return smartCompare(tertiaryA, tertiaryB);
            }

            // If secondary values are equal and no tertiary sort, fall back to name
            if (secondaryA === secondaryB) {
                return smartCompare(a.name.toLowerCase(), b.name.toLowerCase());
            }

            return smartCompare(secondaryA, secondaryB);
        }

        // If values are equal and no secondary sort, fall back to name
        if (valueA === valueB) {
            return smartCompare(a.name.toLowerCase(), b.name.toLowerCase());
        }

        return smartCompare(valueA, valueB);
    });

    return sortedEntries;
}

// Extract value from an entry's lines
function extractValueFromEntry(entry, param) {
    for (let line of entry.lines) {
        // Try with original casing first
        let value = extractValue(line, param);
        if (value) {
            return value;
        }

        // Try with first letter capitalized
        if (param.length > 0) {
            const capitalized = param.charAt(0).toUpperCase() + param.slice(1);
            value = extractValue(line, capitalized);
            if (value) {
                return value;
            }
        }
    }
    return '';
}

// Reconstruct configuration from parsed data
function reconstructConfig(sections, sortOptions, removeBackslashes = false) {
    let output = fileHeader + '\n#\n';

    // Sort sections alphabetically
    const sectionsToProcess = Object.keys(sections).sort();

    sectionsToProcess.forEach((section, sectionIndex) => {
        const sortBy = sortOptions[`config_${section}`] || 'name';
        const secondarySortBy = sortOptions[`config_${section}_secondary`] || '';
        const tertiarySortBy = sortOptions[`config_${section}_tertiary`] || '';
        const entries = sections[section];
        if (!entries) {
            return; // Skip if section not found
        }

        const sortedEntries = sortEntries(section, entries, sortBy, secondarySortBy, tertiarySortBy);

        output += `${section}:\n\n`;

        sortedEntries.forEach((entry, index) => {
            let entryContent = entry.lines.join('\n');

            // Remove backslashes and carriage returns if option is enabled
            if (removeBackslashes) {
                // First, remove carriage returns
                entryContent = entryContent.replace(/\r/g, '');

                // Then, join lines that end with backslash with the next line
                const lines = entryContent.split('\n');
                const processedLines = [];

                for (let i = 0; i < lines.length; i++) {
                    let line = lines[i];

                    // Merge lines that end with backslash with the next line(s)
                    while (i < lines.length - 1 && line.trim().endsWith('\\')) {
                        // Remove trailing backslash and whitespace
                        line = line.replace(/\s*\\\s*$/, '');
                        i++;
                        // Add next line with leading whitespace trimmed
                        line += ' ' + lines[i].trim();
                    }

                    processedLines.push(line);
                }

                entryContent = processedLines.join('\n');
            }

            output += entryContent;
            if (index < sortedEntries.length - 1) {
                output += '\n';
            }
        });

        // Add section separator only if not the last section
        if (sectionIndex < sectionsToProcess.length - 1) {
            output += '\n#\n';
        } else {
            output += '\n';
        }
    });

    // Add signature line only if it was present in the original file
    if (fileSignature) {
        output += '#\n' + fileSignature + '\n';
    }

    return output;
}

// Handle file upload
function handleFileUpload() {
    const fileInput = document.getElementById('fileInput');
    const file = fileInput.files[0];

    if (!file) {
        return;
    }

    const reader = new FileReader();
    reader.onload = function (e) {
        currentFileContent = e.target.result;
        document.getElementById('sourceText').value = currentFileContent;

        const result = parseConfig(currentFileContent);
        parsedData = result.sections;
        availableFields = result.fields;
        sectionOrder = result.sectionOrder;
        fileSignature = result.signature; // Store the signature if present
        fileHeader = result.header; // Store the header from the file

        // Generate dynamic configuration UI
        generateConfigUI(availableFields);

        showMessage(`File loaded successfully! Found ${Object.keys(parsedData).length} sections`, 'success');
    };

    reader.onerror = function () {
        showMessage('Error reading file', 'error');
    };

    reader.readAsText(file);
}

// Apply sorting
function applySorting() {
    if (!currentFileContent) {
        showMessage('Please upload a file first', 'error');
        return;
    }

    const sortOptions = {};
    document.querySelectorAll('.sort-select').forEach(select => {
        sortOptions[select.id] = select.value;
    });

    const removeBackslashes = document.getElementById('removeBackslashesCheckbox').checked;
    const sortedOutput = reconstructConfig(parsedData, sortOptions, removeBackslashes);
    document.getElementById('outputText').value = sortedOutput;
    showMessage('File sorted successfully!', 'success');
}

// Save current configuration to JSON file
function saveConfiguration() {
    if (Object.keys(parsedData).length === 0) {
        showMessage('Please upload a file first', 'error');
        return;
    }

    const config = {};
    document.querySelectorAll('.sort-select').forEach(select => {
        const sectionName = select.id.replace('config_', '');
        config[sectionName] = select.value;
    });

    const configJson = JSON.stringify(config, null, 2);
    const element = document.createElement('a');
    element.setAttribute('href', 'data:application/json;charset=utf-8,' + encodeURIComponent(configJson));
    element.setAttribute('download', 'sort-config.json');
    element.style.display = 'none';
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
    showMessage('Configuration saved successfully!', 'success');
}

// Trigger file input for loading configuration
function triggerConfigFileUpload() {
    document.getElementById('configFileInput').click();
}

// Load configuration from JSON file
function loadConfiguration() {
    const fileInput = document.getElementById('configFileInput');
    const file = fileInput.files[0];

    if (!file) {
        return;
    }

    const reader = new FileReader();
    reader.onload = function (e) {
        try {
            const config = JSON.parse(e.target.result);
            applyConfiguration(config);
            showMessage('Configuration loaded successfully!', 'success');
        } catch (error) {
            showMessage('Error parsing configuration file: ' + error.message, 'error');
        }
    };

    reader.onerror = function () {
        showMessage('Error reading configuration file', 'error');
    };

    reader.readAsText(file);
}

// Apply configuration to the current selects
function applyConfiguration(config) {
    for (let sectionName in config) {
        const select = document.getElementById(`config_${sectionName}`);
        if (select) {
            const value = config[sectionName];
            // Check if option exists
            if (Array.from(select.options).find(opt => opt.value === value)) {
                select.value = value;
            }
        }
    }
}
function downloadSorted() {
    const outputText = document.getElementById('outputText').value;
    if (!outputText) {
        showMessage('No sorted output to download', 'error');
        return;
    }

    const element = document.createElement('a');
    element.setAttribute('href', 'data:text/plain;charset=utf-8,' + encodeURIComponent(outputText));
    element.setAttribute('download', 'config_sorted.cfg');
    element.style.display = 'none';
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
    showMessage('File downloaded successfully!', 'success');
}

// Copy to clipboard
function copySorted() {
    const outputText = document.getElementById('outputText');
    if (!outputText.value) {
        showMessage('No sorted output to copy', 'error');
        return;
    }

    outputText.select();
    document.execCommand('copy');
    showMessage('Copied to clipboard!', 'success');
}

// Reset all
function resetAll() {
    document.getElementById('fileInput').value = '';
    document.getElementById('sourceText').value = '';
    document.getElementById('outputText').value = '';
    currentFileContent = '';
    parsedData = {};
    showMessage('All fields reset', 'info');
}

// Show status message
function showMessage(message, type) {
    // Remove existing messages
    const existing = document.querySelector('.status-message');
    if (existing) {
        existing.remove();
    }

    const messageDiv = document.createElement('div');
    messageDiv.className = `status-message ${type}`;
    messageDiv.textContent = message;

    // Insert after title
    const h1 = document.querySelector('h1');
    h1.insertAdjacentElement('afterend', messageDiv);

    // Auto-remove success/info messages after 3 seconds
    if (type !== 'error') {
        setTimeout(() => {
            messageDiv.remove();
        }, 3000);
    }
}

// Initialize
document.addEventListener('DOMContentLoaded', function () {
    console.log('SYSPAR Configuration Sorter loaded and ready');

    // Attach file upload handler to file input change event
    document.getElementById('fileInput').addEventListener('change', handleFileUpload);

    // Attach configuration file loader
    document.getElementById('configFileInput').addEventListener('change', loadConfiguration);
});
