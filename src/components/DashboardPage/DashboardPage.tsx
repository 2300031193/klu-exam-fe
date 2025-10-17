import React, { useState } from 'react';
import { Button, Container, Row, Col, Form, Alert, Spinner, Card } from 'react-bootstrap';
import jsPDF from 'jspdf';
import './DashboardPage.css';

interface Question {
  number: number;
  question: string;
  options: { a: string; b: string; c: string; d: string; };
  answer: string;
}

// This helper function escapes special characters for use in a RegExp.
const escapeRegex = (str: string) => {
  return str.replace(/[.*+?^${}()|[\\]/g, '\\$&');
};

// This function normalizes corrupted text extracted from files.
const normalizeCorruptedText = (text: string): string => {
  // Step 1: Remove ampersands.
  let cleanedText = text.replace(/&/g, '');
  // Step 2: Collapse horizontal whitespace (spaces, tabs) but preserve newlines.
  cleanedText = cleanedText.replace(/[ 	]+/g, ' ');

  // Step 3: Normalize non-ASCII characters.
  const replacements: { [key: string]: string } = {
    '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4',
    '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9',
    '×': 'x', '·': 'x', '–': '-', '—': '-',
    '‘': "'", '’': "'", '“': '"', '”': '"',
    'ﬁ': 'fi', 'ﬂ': 'fl', 'ˆ': '^',
  };

  const regex = new RegExp(Object.keys(replacements).map(escapeRegex).join('|'), 'g');
  cleanedText = cleanedText.replace(regex, (match) => replacements[match]);

  return cleanedText;
};

const DashboardPage: React.FC = () => {
  const [files, setFiles] = useState<{ [key: string]: File | null }>({
    maths: null,
    physics: null,
    chemistry: null,
  });
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, files: inputFiles } = e.target;
    if (inputFiles && inputFiles.length > 0) {
      setFiles(prev => ({ ...prev, [name]: inputFiles[0] }));
    }
  };

  const parseFileContent = (content: string): Question[] => {
    const questions: Question[] = [];
    const lines = content.split(/\r?\n/).map(line => line.trim()).filter(line => line);
  
    let i = 0;
    while (i < lines.length) {
      const questionLine = lines[i];
      const questionMatch = questionLine.match(/^(\d+)\.\s+(.*)/);
  
      if (questionMatch) {
        const number = parseInt(questionMatch[1], 10);
        let question = questionMatch[2];
        i++;
  
        while (i < lines.length && !lines[i].match(/^[a-d]\.\s+/) && !lines[i].match(/^Answer:\s+/i)) {
          question += ' ' + lines[i];
          i++;
        }
  
        const options: { a?: string; b?: string; c?: string; d?: string } = {};
        while (i < lines.length && lines[i].match(/^[a-d]\.\s+/)) {
          const optionMatch = lines[i].match(/^([a-d])\.\s+(.*)/);
          if (optionMatch) {
            const key = optionMatch[1] as 'a' | 'b' | 'c' | 'd';
            options[key] = optionMatch[2];
          }
          i++;
        }
  
        let answer = '';
        if (i < lines.length && lines[i].match(/^Answer:\s+/i)) {
          const answerMatch = lines[i].match(/^Answer:\s+(.*)/i);
          if (answerMatch) {
            answer = answerMatch[1];
          }
          i++;
        }
  
        if (number && question && options.a && options.b && options.c && options.d && answer) {
          questions.push({
            number,
            question,
            options: options as { a: string; b: string; c: string; d: string; },
            answer,
          });
        }
      } else {
        i++;
      }
    }
  
    return questions;
  };

  const generateQuestionPaper = async () => {
    if (!files.maths || !files.physics || !files.chemistry) {
      setError('Please upload all three subject files.');
      return;
    }

    setLoading(true);
    setError('');
    setQuestions([]);
    setAnswers([]);

    try {
      const allQuestions: Question[] = [];
      for (const subject of ['maths', 'physics', 'chemistry']) { // Keep order
        const file = files[subject];
        if (file) {
          const fileText = await file.text();
          const cleanText = normalizeCorruptedText(fileText);
          const parsedQuestions = parseFileContent(cleanText);
          const randomQuestions = parsedQuestions.sort(() => 0.5 - Math.random()).slice(0, 25);
          allQuestions.push(...randomQuestions);
        }
      }

      // No final shuffle, keep subject order
      setQuestions(allQuestions);
      setAnswers(allQuestions.map(q => q.answer));
    } catch (e) {
      setError('Failed to generate question paper. Please check the file format.');
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const downloadQuestionPaper = () => {
    if (questions.length === 0) {
      setError('Please generate the question paper first.');
      return;
    }
  
    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.text('KLEEE Question Paper', 105, 20, { align: 'center' });
    doc.setFontSize(12);
    let yPos = 30;
  
    const subjects = ['Maths', 'Physics', 'Chemistry'];

    questions.forEach((q, index) => {
      // Add subject header
      if (index === 0 || index === 25 || index === 50) {
        if (yPos > 260) { // check for page break before header
          doc.addPage();
          yPos = 20;
        }
        doc.setFontSize(16);
        doc.text(subjects[Math.floor(index / 25)], 105, yPos, { align: 'center' });
        yPos += 15;
        doc.setFontSize(12);
      }

      if (yPos > 280) { // check for page break
        doc.addPage();
        yPos = 20;
      }
  
      const questionText = `${index + 1}. ${q.question}`;
      const splitQuestion = doc.splitTextToSize(questionText, 180);
      doc.text(splitQuestion, 14, yPos);
      yPos += (splitQuestion.length * 7);
  
      const options = Object.values(q.options);
      options.forEach((opt, i) => {
        if (yPos > 280) {
          doc.addPage();
          yPos = 20;
        }
        const optionChar = String.fromCharCode(97 + i); // a, b, c, d
        const optionText = `${optionChar}. ${opt}`;
        const splitOption = doc.splitTextToSize(optionText, 170);
        doc.text(splitOption, 20, yPos);
        yPos += (splitOption.length * 7);
      });
      yPos += 7; // extra space between questions
    });
  
    doc.save('KLEEE_Question_Paper.pdf');
  };

  const downloadAnswerKey = () => {
    if (answers.length === 0) {
      setError('Please generate the question paper first.');
      return;
    }

    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.text('Answer Key', 105, 20, { align: 'center' });
    doc.setFontSize(12);
    let yPos = 30;
    answers.forEach((answer, index) => {
      if (yPos > 280) {
        doc.addPage();
        yPos = 20;
      }
      doc.text(`${index + 1}. ${answer}`, 14, yPos);
      yPos += 8;
    });
    doc.save('KLEEE_Answer_Key.pdf');
  };

  return (

<div className="dashboard-background">
  <Container className="py-5">
    <div className="text-center mb-5">
      <h1 className="main-header-title">AI Question Paper Generator</h1>
    </div>

    <Row className="justify-content-center">
      <Col md={10} lg={8}>
        <Card className="main-card mb-4">
          <Card.Body>
            <h2 className="text-center mb-4 card-header-title">Upload Your Question Files</h2>
            {error && <Alert variant="danger">{error}</Alert>}
            <div className="file-upload-area">
              <Row>
                {['maths', 'physics', 'chemistry'].map(subject => (
                  <Col key={subject} md={4} className="text-center">
                    <div className={`subject-upload-wrapper ${files[subject] ? 'file-uploaded' : ''}`}>
                      <div className="subject-icon-wrapper">
                        <div className="subject-icon">{subject === 'maths' ? '🧮' : subject === 'physics' ? '🔬' : '🧪'}</div>
                        <div className="checkmark">✓</div>
                      </div>
                      <h5 className="subject-title">{subject.charAt(0).toUpperCase() + subject.slice(1)}</h5>
                      <p className="file-name">{files[subject]?.name || 'No file selected'}</p>
                      <Form.Control type="file" name={subject} onChange={handleFileChange} accept=".txt" className="file-upload-input" />
                    </div>
                  </Col>
                ))}
              </Row>
            </div>
            <div className="text-center mt-4">
              <Button
                variant="primary"
                className="generate-btn me-2"
                onClick={generateQuestionPaper}
                disabled={loading}
              >
                {loading ? <Spinner as="span" animation="border" size="sm" /> : 'Generate Question Paper'}
              </Button>
              <Button
                variant="outline-primary"
                className="download-btn me-2"
                onClick={downloadQuestionPaper}
                disabled={questions.length === 0}
              >
                Download Question Paper
              </Button>
              <Button
                variant="outline-secondary"
                className="download-btn"
                onClick={downloadAnswerKey}
                disabled={questions.length === 0}
              >
                Download Answer Key
              </Button>
            </div>
          </Card.Body>
        </Card>

        {questions.length > 0 && (
          <Card className="main-card">
            <Card.Body>
              <h2 className="text-center mb-4 card-header-title">Generated Question Paper</h2>
              {questions.map((q, index) => (
                <React.Fragment key={index}>
                  {index === 0 && <h3 className="text-center my-4">Maths</h3>}
                  {index === 25 && <h3 className="text-center my-4">Physics</h3>}
                  {index === 50 && <h3 className="text-center my-4">Chemistry</h3>}
                  <div className="mb-4 question-item">
                    <p className="fw-bold question-text">{index + 1}. {q.question}</p>
                    <ol type="a" className="options-list">
                      {Object.values(q.options).map((opt, i) => (
                        <li key={i} className="option-text">{opt}</li>
                      ))}
                    </ol>
                  </div>
                </React.Fragment>
              ))}
            </Card.Body>
          </Card>
        )}
      </Col>
    </Row>
  </Container>
</div>

  );
};

export default DashboardPage;